import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { analyzeImpact } from "../core/graph.js";
import { searchKnownIncidents } from "../core/incidents.js";
import { calculateFreshness, type KnowledgeBase } from "../core/loader.js";
import { SdlcStageSchema } from "../core/schemas.js";
import { recommendSkills } from "../core/skills.js";

export interface ToolRegistrationOptions {
  now?: () => Date;
}

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

function jsonToolResponse(payload: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

function errorToolResponse(message: string) {
  return {
    isError: true,
    content: [
      {
        type: "text" as const,
        text: message,
      },
    ],
  };
}

export function registerTools(
  server: McpServer,
  kb: KnowledgeBase,
  options: ToolRegistrationOptions = {},
): void {
  const getNow = options.now ?? (() => new Date());

  // 1. analyze_impact
  server.registerTool(
    "analyze_impact",
    {
      title: "Analyze Dependency Impact",
      description:
        "Computes upstream and downstream impacts (hard and implicit dependencies), shared-resource neighbors, and an optional Mermaid flowchart.",
      inputSchema: {
        targetId: z.string().trim().min(1).describe("Target project ID"),
        maxDepth: z
          .number()
          .int()
          .min(1)
          .max(10)
          .default(3)
          .describe("Maximum traversal depth (default: 3)"),
        includeMermaid: z
          .boolean()
          .default(true)
          .describe("Include deterministic Mermaid flowchart (default: true)"),
      },
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async ({ targetId, maxDepth, includeMermaid }) => {
      try {
        const result = analyzeImpact(kb, {
          targetId,
          maxDepth,
          includeMermaid,
        });
        return jsonToolResponse(result);
      } catch (err) {
        return errorToolResponse(
          err instanceof Error ? err.message : String(err),
        );
      }
    },
  );

  // 2. search_known_incidents
  server.registerTool(
    "search_known_incidents",
    {
      title: "Search Known Incidents",
      description:
        "Searches recorded engineering incidents by symptom, error code, root cause, or system ID.",
      inputSchema: {
        query: z
          .string()
          .describe("Symptom, error message, or keyword to search"),
        systemId: z
          .string()
          .trim()
          .min(1)
          .optional()
          .describe("Optional project/system ID filter"),
        limit: z
          .number()
          .int()
          .min(1)
          .max(20)
          .default(5)
          .describe("Maximum incidents to return (default: 5)"),
      },
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async ({ query, systemId, limit }) => {
      const result = searchKnownIncidents(kb, { query, systemId, limit });
      return jsonToolResponse(result);
    },
  );

  // 3. recommend_skills
  server.registerTool(
    "recommend_skills",
    {
      title: "Recommend SDLC Skills",
      description:
        "Recommends applicable engineering skills and checklists by project, SDLC stage, or tech stack.",
      inputSchema: {
        projectId: z
          .string()
          .trim()
          .min(1)
          .optional()
          .describe("Optional project ID to infer type and tech stack"),
        stage: SdlcStageSchema.optional().describe(
          "Optional SDLC stage (refinement | dev | incident | mep | post-mep)",
        ),
        stack: z
          .string()
          .trim()
          .min(1)
          .optional()
          .describe("Optional technology/stack filter"),
        limit: z
          .number()
          .int()
          .min(1)
          .max(20)
          .default(5)
          .describe("Maximum skills to return (default: 5)"),
      },
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async ({ projectId, stage, stack, limit }) => {
      try {
        const result = recommendSkills(kb, { projectId, stage, stack, limit });
        return jsonToolResponse(result);
      } catch (err) {
        return errorToolResponse(
          err instanceof Error ? err.message : String(err),
        );
      }
    },
  );

  // 4. get_project_context
  server.registerTool(
    "get_project_context",
    {
      title: "Get Project Context",
      description:
        "Returns a compact all-in-one context bundle for a project: profile, freshness, direct dependencies (hop=1), recent incidents, and recommended skills.",
      inputSchema: {
        projectId: z.string().trim().min(1).describe("Project ID"),
      },
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async ({ projectId }) => {
      const project = kb.projectsById.get(projectId);
      if (!project) {
        return errorToolResponse(`Project not found: ${projectId}`);
      }

      const freshness = calculateFreshness(project.last_verified_at, getNow());
      const directImpact = analyzeImpact(kb, {
        targetId: projectId,
        maxDepth: 1,
        includeMermaid: false,
      });
      const recentIncidents = searchKnownIncidents(kb, {
        query: "",
        systemId: projectId,
        limit: 5,
      });
      const skills = recommendSkills(kb, {
        projectId,
        limit: 5,
      });

      return jsonToolResponse({
        project,
        freshness,
        direct_dependencies: {
          upstream: directImpact.upstream,
          downstream: directImpact.downstream,
          shared_resource_neighbors: directImpact.shared_resource_neighbors,
        },
        recent_incidents: recentIncidents.results,
        recommended_skills: skills.results,
      });
    },
  );
}

