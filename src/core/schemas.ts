import { z } from "zod";

export const SCHEMA_VERSION = 1 as const;

export function isValidCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [yearStr, monthStr, dayStr] = value.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected date in YYYY-MM-DD format")
  .refine(isValidCalendarDate, "Invalid calendar date");

export const ProjectTypeSchema = z.enum([
  "legacy",
  "api",
  "batch",
  "frontend",
  "library",
]);

export const CiCdProviderSchema = z.enum([
  "azure-pipelines",
  "github-actions",
  "jenkins",
  "none",
]);

export const ProjectSchema = z.object({
  schema_version: z.literal(SCHEMA_VERSION),
  id: z.string().trim().min(1),
  name: z.string().trim().min(1),
  type: ProjectTypeSchema,
  domain: z.string().trim().min(1),
  business_group: z.string().trim().min(1).optional(),
  owner: z.string().trim().min(1),
  last_verified_at: IsoDateSchema.optional(),
  business_summary: z.string().trim().min(1),
  tech: z
    .object({
      stack: z.array(z.string().trim().min(1)).default([]),
      runtime: z.string().trim().min(1).optional(),
      build_tool: z.string().trim().min(1).optional(),
      repo_url: z.string().trim().min(1).optional(),
    })
    .optional(),
  ci_cd: z
    .object({
      provider: CiCdProviderSchema,
      pipeline_url: z.string().trim().min(1).optional(),
      quality: z
        .object({
          sonarqube_enabled: z.boolean(),
          sonarqube_url: z.string().trim().min(1).optional(),
        })
        .optional(),
    })
    .optional(),
  shared_resources: z
    .object({
      servers: z.array(z.string().trim().min(1)).default([]),
      databases: z.array(z.string().trim().min(1)).default([]),
      folders: z.array(z.string().trim().min(1)).default([]),
    })
    .optional(),
  critical_notes: z.array(z.string().trim().min(1)).default([]),
});

export const DependencyRelationSchema = z.enum([
  "calls_api",
  "generates_file",
  "triggers",
  "updates_table",
  "must_run_before",
  "co_changed_with",
]);

export const DependencyKindSchema = z.enum(["hard", "implicit"]);

export const DependencyEdgeSchema = z
  .object({
    from: z.string().trim().min(1),
    to: z.string().trim().min(1),
    relation: DependencyRelationSchema,
    kind: DependencyKindSchema,
    reason: z.string().trim().min(1).optional(),
  })
  .superRefine((edge, ctx) => {
    if (edge.kind === "implicit" && !edge.reason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reason"],
        message: 'Implicit dependencies must include a non-empty "reason"',
      });
    }
  });

export const DependenciesFileSchema = z.object({
  schema_version: z.literal(SCHEMA_VERSION),
  dependencies: z.array(DependencyEdgeSchema).default([]),
});

export const IncidentSchema = z.object({
  schema_version: z.literal(SCHEMA_VERSION),
  id: z.string().trim().min(1),
  title: z.string().trim().min(1),
  systems: z.array(z.string().trim().min(1)).min(1),
  symptoms: z.array(z.string().trim().min(1)).min(1),
  root_cause: z.string().trim().min(1),
  resolution: z.string().trim().min(1),
  prevention: z.string().trim().min(1).optional(),
  recorded_at: IsoDateSchema,
});

export const SdlcStageSchema = z.enum([
  "refinement",
  "dev",
  "incident",
  "mep",
  "post-mep",
]);

export const SkillEntrySchema = z.object({
  id: z.string().trim().min(1),
  title: z.string().trim().min(1),
  sdlc_stages: z.array(SdlcStageSchema).default([]),
  project_types: z.array(ProjectTypeSchema).default([]),
  stacks: z.array(z.string().trim().min(1)).default([]),
  summary: z.string().trim().min(1),
  reference: z.string().trim().min(1),
});

export const SkillsCatalogSchema = z.object({
  schema_version: z.literal(SCHEMA_VERSION),
  skills: z.array(SkillEntrySchema).default([]),
});

export const SchemaTypeSchema = z.enum([
  "project",
  "dependencies",
  "incident",
  "skill",
]);

export type Project = z.infer<typeof ProjectSchema>;
export type ProjectType = z.infer<typeof ProjectTypeSchema>;
export type DependencyEdge = z.infer<typeof DependencyEdgeSchema>;
export type DependenciesFile = z.infer<typeof DependenciesFileSchema>;
export type Incident = z.infer<typeof IncidentSchema>;
export type SdlcStage = z.infer<typeof SdlcStageSchema>;
export type SkillEntry = z.infer<typeof SkillEntrySchema>;
export type SkillsCatalog = z.infer<typeof SkillsCatalogSchema>;
export type SchemaType = z.infer<typeof SchemaTypeSchema>;

export const SCHEMA_TEMPLATES: Record<SchemaType, string> = {
  project: `schema_version: 1
id: "<project-id>"
name: "<Human Readable Name>"
type: api # legacy | api | batch | frontend | library
domain: "<Business Domain>"
business_group: "<optional-business-group>"
owner: "<squad-or-team>"
last_verified_at: "YYYY-MM-DD" # optional

business_summary: >
  Concise description of what this system does for the business.

tech:
  stack: ["Node.js", "TypeScript"]
  runtime: "Node 22"
  build_tool: "npm"
  repo_url: "https://git.example.internal/org/project-id"

ci_cd:
  provider: "github-actions" # azure-pipelines | github-actions | jenkins | none
  pipeline_url: "https://ci.example.internal/pipelines/project-id"
  quality:
    sonarqube_enabled: true
    sonarqube_url: "https://sonar.example.internal/dashboard?id=project-id"

shared_resources:
  servers: []
  databases: []
  folders: []

critical_notes:
  - "Important operational constraint or runbook warning."
`,
  dependencies: `schema_version: 1
dependencies:
  - from: "<source-project-id>"
    to: "<target-project-id>"
    relation: calls_api # calls_api | generates_file | triggers | updates_table | must_run_before | co_changed_with
    kind: hard # hard | implicit
    reason: "Required context when kind is implicit."
`,
  incident: `schema_version: 1
id: "inc-YYYY-NNN"
title: "<Concise incident title>"
systems: ["<project-id>"]
symptoms:
  - "<Observable error message or exit code>"
root_cause: "<Root cause summary>"
resolution: "<Step-by-step fix or workaround>"
prevention: "<Action to prevent recurrence>"
recorded_at: "YYYY-MM-DD"
`,
  skill: `schema_version: 1
skills:
  - id: "<skill-id>"
    title: "<Skill or checklist title>"
    sdlc_stages: ["dev", "mep"] # refinement | dev | incident | mep | post-mep
    project_types: ["api", "batch"] # legacy | api | batch | frontend | library
    stacks: ["Java 17", "Control-M"]
    summary: "<When and why to apply this skill>"
    reference: "docs/skills/<skill-id>.md"
`,
};
