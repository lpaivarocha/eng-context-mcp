import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { createConnectedTestClient } from "./helpers.js";

describe("MCP Contract: Resources & Resource Templates", () => {
  it("lists static resources and resource templates", async () => {
    const { client, close } = await createConnectedTestClient();
    try {
      const resources = await client.listResources();
      const uris = resources.resources.map((r) => r.uri);
      assert.ok(uris.includes("eng://catalog/projects"));
      assert.ok(uris.includes("eng://dependencies/graph"));
      assert.ok(uris.includes("eng://skills/catalog"));

      const templates = await client.listResourceTemplates();
      const templateUris = templates.resourceTemplates.map(
        (t) => t.uriTemplate,
      );
      assert.ok(templateUris.includes("eng://projects/{id}"));
      assert.ok(templateUris.includes("eng://schemas/{type}"));
    } finally {
      await close();
    }
  });

  it("reads eng://catalog/projects with freshness statuses (fresh, stale, unknown)", async () => {
    const { client, close } = await createConnectedTestClient();
    try {
      const res = await client.readResource({ uri: "eng://catalog/projects" });
      const content = res.contents[0];
      assert.ok("text" in content);
      const parsed = JSON.parse(content.text) as {
        total: number;
        projects: Array<{ id: string; freshness: { status: string } }>;
      };

      assert.equal(parsed.total, 3);
      const byId = new Map(parsed.projects.map((p) => [p.id, p]));
      assert.equal(byId.get("api-pagamentos")?.freshness.status, "fresh");
      assert.equal(byId.get("batch-fechamento-01")?.freshness.status, "stale");
      assert.equal(
        byId.get("batch-relatorio-risco")?.freshness.status,
        "unknown",
      );
    } finally {
      await close();
    }
  });

  it("reads eng://projects/{id} and rejects unknown project IDs", async () => {
    const { client, close } = await createConnectedTestClient();
    try {
      const res = await client.readResource({
        uri: "eng://projects/batch-fechamento-01",
      });
      const content = res.contents[0];
      assert.ok("text" in content);
      const parsed = JSON.parse(content.text) as {
        id: string;
        owner: string;
        freshness: { status: string };
      };
      assert.equal(parsed.id, "batch-fechamento-01");
      assert.equal(parsed.owner, "squad-core-ops");
      assert.equal(parsed.freshness.status, "stale");

      await assert.rejects(
        () => client.readResource({ uri: "eng://projects/does-not-exist" }),
        /Project not found/,
      );
    } finally {
      await close();
    }
  });

  it("reads eng://dependencies/graph and eng://skills/catalog", async () => {
    const { client, close } = await createConnectedTestClient();
    try {
      const graphRes = await client.readResource({
        uri: "eng://dependencies/graph",
      });
      const graphContent = graphRes.contents[0];
      assert.ok("text" in graphContent);
      const graph = JSON.parse(graphContent.text) as {
        nodes: unknown[];
        edges: unknown[];
      };
      assert.equal(graph.nodes.length, 3);
      assert.equal(graph.edges.length, 2);

      const skillsRes = await client.readResource({
        uri: "eng://skills/catalog",
      });
      const skillsContent = skillsRes.contents[0];
      assert.ok("text" in skillsContent);
      const skills = JSON.parse(skillsContent.text) as {
        total: number;
        skills: Array<{ id: string }>;
      };
      assert.equal(skills.total, 1);
      assert.equal(skills.skills[0].id, "pre-mep-batch-check");
    } finally {
      await close();
    }
  });

  it("reads eng://schemas/{type} for valid types and rejects unsupported types", async () => {
    const { client, close } = await createConnectedTestClient();
    try {
      for (const type of ["project", "dependencies", "incident", "skill"]) {
        const res = await client.readResource({
          uri: `eng://schemas/${type}`,
        });
        const content = res.contents[0];
        assert.ok("text" in content);
        assert.ok(content.text.includes("schema_version: 1"));
      }

      await assert.rejects(
        () => client.readResource({ uri: "eng://schemas/invalid-type" }),
        /Unsupported schema type/,
      );
    } finally {
      await close();
    }
  });
});

