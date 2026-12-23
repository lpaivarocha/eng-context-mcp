import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { ZodError } from "zod";
import {
  DependenciesFileSchema,
  DependencyEdge,
  Incident,
  IncidentSchema,
  isValidCalendarDate,
  Project,
  ProjectSchema,
  SkillEntry,
  SkillsCatalogSchema,
} from "./schemas.js";

export const DEFAULT_STALE_THRESHOLD_DAYS = 90;

export type FreshnessStatus = "fresh" | "stale" | "unknown";

export interface FreshnessInfo {
  status: FreshnessStatus;
  last_verified_at: string | null;
  days_since_verified: number | null;
  threshold_days: number;
}

export interface KnowledgeBase {
  rootDir: string;
  projects: Project[];
  projectsById: ReadonlyMap<string, Project>;
  dependencies: DependencyEdge[];
  incidents: Incident[];
  skills: SkillEntry[];
}

export class KnowledgeValidationError extends Error {
  public readonly issues: string[];

  constructor(issues: string[]) {
    super(
      `Knowledge validation failed (${issues.length} issue${issues.length === 1 ? "" : "s"}):\n- ${issues.join("\n- ")}`,
    );
    this.name = "KnowledgeValidationError";
    this.issues = issues;
  }
}

export function calculateFreshness(
  lastVerifiedAt?: string,
  now: Date = new Date(),
  thresholdDays: number = DEFAULT_STALE_THRESHOLD_DAYS,
): FreshnessInfo {
  if (!lastVerifiedAt || !isValidCalendarDate(lastVerifiedAt)) {
    return {
      status: "unknown",
      last_verified_at: lastVerifiedAt ?? null,
      days_since_verified: null,
      threshold_days: thresholdDays,
    };
  }

  if (Number.isNaN(now.getTime())) {
    return {
      status: "unknown",
      last_verified_at: lastVerifiedAt,
      days_since_verified: null,
      threshold_days: thresholdDays,
    };
  }

  const verifiedUtcMs = Date.parse(`${lastVerifiedAt}T00:00:00Z`);
  const nowUtcMidnightMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  const diffDays = Math.floor(
    (nowUtcMidnightMs - verifiedUtcMs) / (1000 * 60 * 60 * 24),
  );

  if (diffDays < 0) {
    return {
      status: "unknown",
      last_verified_at: lastVerifiedAt,
      days_since_verified: diffDays,
      threshold_days: thresholdDays,
    };
  }

  return {
    status: diffDays > thresholdDays ? "stale" : "fresh",
    last_verified_at: lastVerifiedAt,
    days_since_verified: diffDays,
    threshold_days: thresholdDays,
  };
}

function isYamlFile(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  return lower.endsWith(".yaml") || lower.endsWith(".yml");
}

function listYamlFiles(dirPath: string): string[] {
  return fs
    .readdirSync(dirPath, { withFileTypes: true })
    .filter((entry) => entry.isFile() && isYamlFile(entry.name))
    .map((entry) => path.join(dirPath, entry.name))
    .sort((a, b) => a.localeCompare(b));
}

function formatZodError(filePath: string, error: ZodError): string[] {
  return error.issues.map((issue) => {
    const fieldPath = issue.path.length > 0 ? issue.path.join(".") : "<root>";
    return `${filePath} [${fieldPath}]: ${issue.message}`;
  });
}

function readAndParseYaml(filePath: string): unknown {
  const raw = fs.readFileSync(filePath, "utf8");
  return parseYaml(raw);
}

export function loadKnowledgeDir(knowledgeDir: string): KnowledgeBase {
  const rootDir = path.resolve(knowledgeDir);
  if (!fs.existsSync(rootDir) || !fs.statSync(rootDir).isDirectory()) {
    throw new KnowledgeValidationError([
      `Knowledge directory does not exist or is not a directory: ${rootDir}`,
    ]);
  }

  const projectsDir = path.join(rootDir, "projects");
  if (!fs.existsSync(projectsDir) || !fs.statSync(projectsDir).isDirectory()) {
    throw new KnowledgeValidationError([
      `Required directory missing: ${projectsDir}`,
    ]);
  }

  const issues: string[] = [];
  const projects: Project[] = [];
  const projectsById = new Map<string, Project>();

  for (const filePath of listYamlFiles(projectsDir)) {
    const relPath = path.relative(rootDir, filePath);
    let parsed: unknown;
    try {
      parsed = readAndParseYaml(filePath);
    } catch (err) {
      issues.push(
        `${relPath}: Invalid YAML (${err instanceof Error ? err.message : String(err)})`,
      );
      continue;
    }

    const result = ProjectSchema.safeParse(parsed);
    if (!result.success) {
      issues.push(...formatZodError(relPath, result.error));
      continue;
    }

    const project = result.data;
    if (projectsById.has(project.id)) {
      issues.push(`${relPath} [id]: Duplicate project id "${project.id}"`);
      continue;
    }

    projectsById.set(project.id, project);
    projects.push(project);
  }

  projects.sort((a, b) => a.id.localeCompare(b.id));

  // Optional: dependencies.yaml
  const dependencies: DependencyEdge[] = [];
  const dependenciesPath = path.join(rootDir, "dependencies.yaml");
  if (fs.existsSync(dependenciesPath)) {
    const relPath = path.relative(rootDir, dependenciesPath);
    if (!fs.statSync(dependenciesPath).isFile()) {
      issues.push(`${relPath}: Expected a file, found a non-file entry`);
    } else {
      try {
        const parsed = readAndParseYaml(dependenciesPath);
        if (parsed !== null && parsed !== undefined) {
          const result = DependenciesFileSchema.safeParse(parsed);
          if (!result.success) {
            issues.push(...formatZodError(relPath, result.error));
          } else {
            for (const [index, edge] of result.data.dependencies.entries()) {
              if (!projectsById.has(edge.from)) {
                issues.push(
                  `${relPath} [dependencies.${index}.from]: Unknown project id "${edge.from}"`,
                );
              }
              if (!projectsById.has(edge.to)) {
                issues.push(
                  `${relPath} [dependencies.${index}.to]: Unknown project id "${edge.to}"`,
                );
              }
              dependencies.push(edge);
            }
          }
        }
      } catch (err) {
        issues.push(
          `${relPath}: Invalid YAML (${err instanceof Error ? err.message : String(err)})`,
        );
      }
    }
  }

  // Optional: incidents/
  const incidents: Incident[] = [];
  const incidentIds = new Set<string>();
  const incidentsDir = path.join(rootDir, "incidents");
  if (fs.existsSync(incidentsDir)) {
    if (!fs.statSync(incidentsDir).isDirectory()) {
      issues.push("incidents: Expected a directory, found a non-directory entry");
    } else {
      for (const filePath of listYamlFiles(incidentsDir)) {
        const relPath = path.relative(rootDir, filePath);
        let parsed: unknown;
        try {
          parsed = readAndParseYaml(filePath);
        } catch (err) {
          issues.push(
            `${relPath}: Invalid YAML (${err instanceof Error ? err.message : String(err)})`,
          );
          continue;
        }

        const result = IncidentSchema.safeParse(parsed);
        if (!result.success) {
          issues.push(...formatZodError(relPath, result.error));
          continue;
        }

        const incident = result.data;
        if (incidentIds.has(incident.id)) {
          issues.push(`${relPath} [id]: Duplicate incident id "${incident.id}"`);
          continue;
        }

        for (const [index, systemId] of incident.systems.entries()) {
          if (!projectsById.has(systemId)) {
            issues.push(
              `${relPath} [systems.${index}]: Unknown project id "${systemId}"`,
            );
          }
        }

        incidentIds.add(incident.id);
        incidents.push(incident);
      }
    }
  }

  incidents.sort((a, b) => {
    const dateCmp = b.recorded_at.localeCompare(a.recorded_at);
    return dateCmp !== 0 ? dateCmp : a.id.localeCompare(b.id);
  });

  // Optional: skills/catalog.yaml
  const skills: SkillEntry[] = [];
  const skillIds = new Set<string>();
  const skillsCatalogPath = path.join(rootDir, "skills", "catalog.yaml");
  if (fs.existsSync(skillsCatalogPath)) {
    const relPath = path.relative(rootDir, skillsCatalogPath);
    try {
      const parsed = readAndParseYaml(skillsCatalogPath);
      if (parsed !== null && parsed !== undefined) {
        const result = SkillsCatalogSchema.safeParse(parsed);
        if (!result.success) {
          issues.push(...formatZodError(relPath, result.error));
        } else {
          for (const [index, skill] of result.data.skills.entries()) {
            if (skillIds.has(skill.id)) {
              issues.push(
                `${relPath} [skills.${index}.id]: Duplicate skill id "${skill.id}"`,
              );
              continue;
            }
            skillIds.add(skill.id);
            skills.push(skill);
          }
        }
      }
    } catch (err) {
      issues.push(
        `${relPath}: Invalid YAML (${err instanceof Error ? err.message : String(err)})`,
      );
    }
  }

  skills.sort((a, b) => a.id.localeCompare(b.id));

  if (issues.length > 0) {
    throw new KnowledgeValidationError(issues);
  }

  return {
    rootDir,
    projects,
    projectsById,
    dependencies,
    incidents,
    skills,
  };
}
