import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { KnowledgeBase } from "../core/loader.js";
import type { Project } from "../core/schemas.js";

const AudienceSchema = z.enum(["dev", "functional-analyst", "architect"]);

function requireProject(kb: KnowledgeBase, projectId: string): Project {
  const project = kb.projectsById.get(projectId);
  if (!project) {
    throw new Error(`Project not found: ${projectId}`);
  }
  return project;
}

export function registerPrompts(server: McpServer, kb: KnowledgeBase): void {
  // 1. onboard-project
  server.registerPrompt(
    "onboard-project",
    {
      title: "Onboard Project",
      description:
        "Generates tailored onboarding documentation and a Mermaid dependency diagram for a specific audience.",
      argsSchema: {
        projectId: z.string().trim().min(1),
        audience: AudienceSchema,
      },
    },
    async ({ projectId, audience }) => {
      const project = requireProject(kb, projectId);
      const projectLabel = `${project.name} (${project.id})`;

      const audienceFocus: Record<z.infer<typeof AudienceSchema>, string> = {
        dev: "tech stack, build/CI pipeline, SonarQube quality gates, direct dependencies, known incidents, and critical operational notes",
        "functional-analyst":
          "business summary, domain, business group, owner squad, upstream/downstream business flows, and operational risks",
        architect:
          "system boundaries, hard vs implicit dependencies, shared resources (servers, databases, folders), coupling risks, and Mermaid diagram",
      };

      return {
        description: `Onboarding guide for ${projectLabel} tailored to ${audience}.`,
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: [
                `Prepare an onboarding guide for project ${JSON.stringify(projectLabel)} tailored for audience ${JSON.stringify(audience)}.`,
                `1. Call tool "get_project_context" with projectId=${JSON.stringify(projectId)}.`,
                `2. Call tool "analyze_impact" with targetId=${JSON.stringify(projectId)}, maxDepth=2, includeMermaid=true.`,
                `3. Highlight the freshness indicator (warn explicitly if status is "stale" or "unknown").`,
                `4. Focus on: ${audienceFocus[audience]}.`,
                `5. Include the exact Mermaid diagram returned by "analyze_impact".`,
              ].join("\n"),
            },
          },
        ],
      };
    },
  );

  // 2. triage-incident
  server.registerPrompt(
    "triage-incident",
    {
      title: "Triage Incident",
      description:
        "Guides incident investigation by cross-referencing known incidents and upstream dependencies.",
      argsSchema: {
        systemId: z.string().trim().min(1),
        symptom: z.string().trim().min(1),
      },
    },
    async ({ systemId, symptom }) => {
      const project = requireProject(kb, systemId);
      return {
        description: `Incident triage playbook for ${project.name} (${project.id}).`,
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: [
                `Investigate an active incident on system ${JSON.stringify(systemId)} with symptom: ${JSON.stringify(symptom)}.`,
                `1. Call tool "search_known_incidents" with query=${JSON.stringify(symptom)} and systemId=${JSON.stringify(systemId)}.`,
                `2. Call tool "analyze_impact" with targetId=${JSON.stringify(systemId)}, maxDepth=2, includeMermaid=false to inspect upstream dependencies and shared-resource neighbors.`,
                `3. Call tool "recommend_skills" with projectId=${JSON.stringify(systemId)} and stage="incident".`,
                `4. Present: (a) matching historical incidents and proven resolutions, (b) top upstream/shared-resource suspects, and (c) concrete next verification steps.`,
              ].join("\n"),
            },
          },
        ],
      };
    },
  );

  // 3. pre-mep-impact-check
  server.registerPrompt(
    "pre-mep-impact-check",
    {
      title: "Pre-MEP Impact Check",
      description:
        "Produces a pre-release (MEP) checklist crossing hard/implicit dependencies, shared resources, and past incidents.",
      argsSchema: {
        projectId: z.string().trim().min(1),
      },
    },
    async ({ projectId }) => {
      const project = requireProject(kb, projectId);
      return {
        description: `Pre-MEP impact and risk checklist for ${project.name} (${project.id}).`,
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: [
                `Generate a Pre-MEP (pre-release) impact checklist for project ${JSON.stringify(projectId)}.`,
                `1. Call tool "get_project_context" with projectId=${JSON.stringify(projectId)}.`,
                `2. Call tool "analyze_impact" with targetId=${JSON.stringify(projectId)}, maxDepth=3, includeMermaid=true.`,
                `3. Call tool "recommend_skills" with projectId=${JSON.stringify(projectId)} and stage="mep".`,
                `4. Clearly separate: hard technical impacts, implicit/tribal dependency warnings (with reasons), shared-resource neighbors, historical incident preventions, and critical notes.`,
              ].join("\n"),
            },
          },
        ],
      };
    },
  );

  // 4. draft-incident-record
  server.registerPrompt(
    "draft-incident-record",
    {
      title: "Draft Incident Record",
      description:
        "Drafts a schema-compliant YAML incident record ready for a GitOps Pull Request.",
      argsSchema: {
        systemId: z.string().trim().min(1),
        summary: z.string().trim().min(1),
      },
    },
    async ({ systemId, summary }) => {
      const project = requireProject(kb, systemId);
      return {
        description: `Draft GitOps YAML incident record for ${project.name} (${project.id}).`,
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: [
                `Draft a standardized incident YAML file for system ${JSON.stringify(systemId)} based on this summary: ${JSON.stringify(summary)}.`,
                `1. Read resource "eng://schemas/incident" to follow the exact schema_version: 1 contract.`,
                `2. Read resource ${JSON.stringify(`eng://projects/${systemId}`)} (or "eng://catalog/projects") to verify exact project IDs.`,
                `3. Output only valid YAML with no sensitive/PII data, marking any unknown root_cause/prevention with "TODO (confirm with team)".`,
                `4. Remind the user to run the knowledge directory validator before opening the Pull Request.`,
              ].join("\n"),
            },
          },
        ],
      };
    },
  );
}
