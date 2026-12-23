import {
  McpServer,
  ResourceTemplate,
} from "@modelcontextprotocol/sdk/server/mcp.js";
import { calculateFreshness, type KnowledgeBase } from "../core/loader.js";
import { SCHEMA_TEMPLATES, SchemaTypeSchema } from "../core/schemas.js";

export interface ResourceRegistrationOptions {
  now?: () => Date;
}

export function registerResources(
  server: McpServer,
  kb: KnowledgeBase,
  options: ResourceRegistrationOptions = {},
): void {
  const getNow = options.now ?? (() => new Date());

  // 1. eng://catalog/projects
  server.registerResource(
    "projects-catalog",
    "eng://catalog/projects",
    {
      title: "Engineering Projects Catalog",
      description:
        "Summary list of all cataloged engineering systems with freshness indicators.",
      mimeType: "application/json",
    },
    async (uri) => {
      const now = getNow();
      const payload = {
        total: kb.projects.length,
        projects: kb.projects.map((p) => ({
          id: p.id,
          name: p.name,
          type: p.type,
          domain: p.domain,
          business_group: p.business_group ?? null,
          owner: p.owner,
          freshness: calculateFreshness(p.last_verified_at, now),
        })),
      };

      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(payload, null, 2),
          },
        ],
      };
    },
  );

  // 2. eng://projects/{id} (Resource Template)
  server.registerResource(
    "project-details",
    new ResourceTemplate("eng://projects/{id}", {
      list: async () => ({
        resources: kb.projects.map((p) => ({
          uri: `eng://projects/${p.id}`,
          name: p.name,
          description: `${p.type} (${p.domain}) - owner: ${p.owner}`,
          mimeType: "application/json",
        })),
      }),
    }),
    {
      title: "Project Full Profile",
      description:
        "Complete project profile including tech stack, CI/CD, shared resources, critical notes, and freshness.",
      mimeType: "application/json",
    },
    async (uri, variables) => {
      const rawId = Array.isArray(variables.id)
        ? variables.id[0]
        : variables.id;
      const project = rawId ? kb.projectsById.get(rawId) : undefined;
      if (!project) {
        throw new Error(`Project not found: ${String(rawId ?? "")}`);
      }

      const payload = {
        ...project,
        freshness: calculateFreshness(project.last_verified_at, getNow()),
      };

      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(payload, null, 2),
          },
        ],
      };
    },
  );

  // 3. eng://dependencies/graph
  server.registerResource(
    "dependencies-graph",
    "eng://dependencies/graph",
    {
      title: "Dependencies Graph",
      description:
        "Complete engineering dependency graph (nodes + hard and implicit edges).",
      mimeType: "application/json",
    },
    async (uri) => {
      const payload = {
        nodes: kb.projects.map((p) => ({
          id: p.id,
          name: p.name,
          type: p.type,
          domain: p.domain,
          business_group: p.business_group ?? null,
        })),
        edges: kb.dependencies,
      };

      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(payload, null, 2),
          },
        ],
      };
    },
  );

  // 4. eng://skills/catalog
  server.registerResource(
    "skills-catalog",
    "eng://skills/catalog",
    {
      title: "SDLC Skills Catalog",
      description:
        "Catalog of recommended engineering skills and checklists by SDLC stage, project type, and stack.",
      mimeType: "application/json",
    },
    async (uri) => {
      const payload = {
        total: kb.skills.length,
        skills: kb.skills,
      };

      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(payload, null, 2),
          },
        ],
      };
    },
  );

  // 5. eng://schemas/{type} (Resource Template)
  const schemaTypes = SchemaTypeSchema.options;
  server.registerResource(
    "knowledge-schema-template",
    new ResourceTemplate("eng://schemas/{type}", {
      list: async () => ({
        resources: schemaTypes.map((type) => ({
          uri: `eng://schemas/${type}`,
          name: `Schema template: ${type}`,
          description: `Official YAML schema contract for ${type} entries (schema_version: 1).`,
          mimeType: "application/yaml",
        })),
      }),
    }),
    {
      title: "Official Knowledge YAML Schema",
      description:
        "Official YAML template and contract for project, dependencies, incident, or skill entries.",
      mimeType: "application/yaml",
    },
    async (uri, variables) => {
      const rawType = Array.isArray(variables.type)
        ? variables.type[0]
        : variables.type;
      const parsed = SchemaTypeSchema.safeParse(rawType);
      if (!parsed.success) {
        throw new Error(
          `Unsupported schema type "${String(rawType ?? "")}". Supported types: ${schemaTypes.join(", ")}`,
        );
      }

      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/yaml",
            text: SCHEMA_TEMPLATES[parsed.data],
          },
        ],
      };
    },
  );
}

