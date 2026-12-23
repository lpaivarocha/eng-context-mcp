import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { createConnectedTestClient } from "./helpers.js";

function extractText(result: Record<string, unknown>): string {
  assert.ok(Array.isArray(result.content));
  const items = result.content as Array<{ type: string; text?: string }>;
  assert.ok(items.length > 0);
  assert.equal(items[0].type, "text");
  assert.ok(typeof items[0].text === "string");
  return items[0].text;
}

describe("MCP Contract: Tools", () => {
  it("exposes exactly the 4 read-only tools", async () => {
    const { client, close } = await createConnectedTestClient();
    try {
      const { tools } = await client.listTools();
      const names = tools.map((t) => t.name).sort();
      assert.deepEqual(names, [
        "analyze_impact",
        "get_project_context",
        "recommend_skills",
        "search_known_incidents",
      ]);
      for (const tool of tools) {
        assert.equal(tool.annotations?.readOnlyHint, true);
      }
    } finally {
      await close();
    }
  });

  it("calls analyze_impact and returns hard/implicit edges, shared neighbors, and Mermaid", async () => {
    const { client, close } = await createConnectedTestClient();
    try {
      const result = await client.callTool({
        name: "analyze_impact",
        arguments: {
          targetId: "batch-fechamento-01",
          maxDepth: 2,
          includeMermaid: true,
        },
      });
      assert.notEqual(result.isError, true);
      const parsed = JSON.parse(extractText(result)) as {
        upstream: { hard: Array<{ project_id: string }> };
        downstream: { implicit: Array<{ project_id: string }> };
        shared_resource_neighbors: Array<{ project_id: string }>;
        mermaid: string;
      };
      assert.equal(parsed.upstream.hard[0].project_id, "api-pagamentos");
      assert.equal(
        parsed.downstream.implicit[0].project_id,
        "batch-relatorio-risco",
      );
      assert.equal(parsed.shared_resource_neighbors.length, 2);
      assert.ok(parsed.mermaid.startsWith("flowchart LR"));

      const errResult = await client.callTool({
        name: "analyze_impact",
        arguments: { targetId: "non-existent" },
      });
      assert.equal(errResult.isError, true);
      assert.ok(extractText(errResult).includes("Project not found"));
    } finally {
      await close();
    }
  });

  it("calls search_known_incidents with matches and empty results", async () => {
    const { client, close } = await createConnectedTestClient();
    try {
      const result = await client.callTool({
        name: "search_known_incidents",
        arguments: {
          query: "exit code 137",
          systemId: "batch-fechamento-01",
          limit: 5,
        },
      });
      assert.notEqual(result.isError, true);
      const parsed = JSON.parse(extractText(result)) as {
        total_matches: number;
        results: Array<{ id: string }>;
      };
      assert.equal(parsed.total_matches, 1);
      assert.equal(parsed.results[0].id, "inc-2026-014");

      const empty = await client.callTool({
        name: "search_known_incidents",
        arguments: { query: "never-happened-error" },
      });
      const parsedEmpty = JSON.parse(extractText(empty)) as {
        total_matches: number;
        results: unknown[];
      };
      assert.equal(parsedEmpty.total_matches, 0);
      assert.deepEqual(parsedEmpty.results, []);
    } finally {
      await close();
    }
  });

  it("calls recommend_skills and validates projectId", async () => {
    const { client, close } = await createConnectedTestClient();
    try {
      const result = await client.callTool({
        name: "recommend_skills",
        arguments: {
          projectId: "batch-fechamento-01",
          stage: "mep",
        },
      });
      assert.notEqual(result.isError, true);
      const parsed = JSON.parse(extractText(result)) as {
        total_matches: number;
        results: Array<{ id: string }>;
      };
      assert.equal(parsed.total_matches, 1);
      assert.equal(parsed.results[0].id, "pre-mep-batch-check");

      const errResult = await client.callTool({
        name: "recommend_skills",
        arguments: { projectId: "missing" },
      });
      assert.equal(errResult.isError, true);
    } finally {
      await close();
    }
  });

  it("calls get_project_context returning profile, freshness, hop=1 deps, incidents, and skills", async () => {
    const { client, close } = await createConnectedTestClient();
    try {
      const result = await client.callTool({
        name: "get_project_context",
        arguments: { projectId: "batch-fechamento-01" },
      });
      assert.notEqual(result.isError, true);
      const parsed = JSON.parse(extractText(result)) as {
        project: { id: string };
        freshness: { status: string };
        direct_dependencies: {
          upstream: { hard: unknown[] };
          downstream: { implicit: unknown[] };
        };
        recent_incidents: Array<{ id: string }>;
        recommended_skills: Array<{ id: string }>;
      };
      assert.equal(parsed.project.id, "batch-fechamento-01");
      assert.equal(parsed.freshness.status, "stale");
      assert.equal(parsed.direct_dependencies.upstream.hard.length, 1);
      assert.equal(parsed.direct_dependencies.downstream.implicit.length, 1);
      assert.equal(parsed.recent_incidents[0].id, "inc-2026-014");
      assert.equal(parsed.recommended_skills[0].id, "pre-mep-batch-check");

      const errResult = await client.callTool({
        name: "get_project_context",
        arguments: { projectId: "missing" },
      });
      assert.equal(errResult.isError, true);
    } finally {
      await close();
    }
  });

  it("rejects out-of-range maxDepth/limit and invalid enum values via Zod validation", async () => {
    const { client, close } = await createConnectedTestClient();
    try {
      const badDepth = await client.callTool({
        name: "analyze_impact",
        arguments: { targetId: "batch-fechamento-01", maxDepth: 0 },
      });
      assert.equal(badDepth.isError, true);

      const badLimit = await client.callTool({
        name: "search_known_incidents",
        arguments: { query: "lock", limit: -1 },
      });
      assert.equal(badLimit.isError, true);

      const badStage = await client.callTool({
        name: "recommend_skills",
        arguments: { stage: "invalid-stage" },
      });
      assert.equal(badStage.isError, true);
    } finally {
      await close();
    }
  });
});
