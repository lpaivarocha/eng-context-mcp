import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { analyzeImpact } from "../../src/core/graph.js";
import type { KnowledgeBase } from "../../src/core/loader.js";
import type { DependencyEdge, Project } from "../../src/core/schemas.js";

function makeProject(
  id: string,
  overrides: Partial<Project> = {},
): Project {
  return {
    schema_version: 1,
    id,
    name: overrides.name ?? id,
    type: overrides.type ?? "api",
    domain: overrides.domain ?? "Core",
    owner: overrides.owner ?? "squad-core",
    business_summary: overrides.business_summary ?? `Summary for ${id}`,
    critical_notes: overrides.critical_notes ?? [],
    ...overrides,
  };
}

function makeKb(
  projects: Project[],
  dependencies: DependencyEdge[],
): KnowledgeBase {
  return {
    rootDir: "/virtual",
    projects,
    projectsById: new Map(projects.map((p) => [p.id, p])),
    dependencies,
    incidents: [],
    skills: [],
  };
}

describe("analyzeImpact", () => {
  it("computes upstream and downstream impacts separating hard and implicit edges", () => {
    const kb = makeKb(
      [
        makeProject("api-pay", { name: "API Pagamentos" }),
        makeProject("batch-close", {
          name: "Batch Fechamento",
          type: "batch",
          business_group: "billing-pj",
          shared_resources: {
            servers: ["srv-batch-02"],
            databases: ["db-core"],
            folders: ["/mnt/exports"],
          },
        }),
        makeProject("batch-risk", {
          name: "Batch Risco",
          type: "batch",
          shared_resources: {
            servers: [],
            databases: [],
            folders: ["/mnt/exports"],
          },
        }),
        makeProject("legacy-core", {
          name: "Legado Core",
          type: "legacy",
          business_group: "billing-pj",
          shared_resources: {
            servers: [],
            databases: ["db-core"],
            folders: [],
          },
        }),
      ],
      [
        {
          from: "api-pay",
          to: "batch-close",
          relation: "generates_file",
          kind: "hard",
        },
        {
          from: "batch-close",
          to: "batch-risk",
          relation: "must_run_before",
          kind: "implicit",
          reason: "Folder /mnt/exports must be ready before 04:00",
        },
      ],
    );

    const result = analyzeImpact(kb, { targetId: "batch-close" });

    assert.equal(result.target_id, "batch-close");
    assert.equal(result.upstream.hard.length, 1);
    assert.equal(result.upstream.hard[0].project_id, "api-pay");
    assert.equal(result.upstream.implicit.length, 0);

    assert.equal(result.downstream.hard.length, 0);
    assert.equal(result.downstream.implicit.length, 1);
    assert.equal(result.downstream.implicit[0].project_id, "batch-risk");
    assert.equal(
      result.downstream.implicit[0].reason,
      "Folder /mnt/exports must be ready before 04:00",
    );

    assert.equal(result.shared_resource_neighbors.length, 2);
    const riskNeighbor = result.shared_resource_neighbors.find(
      (n) => n.project_id === "batch-risk",
    );
    assert.deepEqual(riskNeighbor?.shared_on, [
      { category: "folder", value: "/mnt/exports" },
    ]);

    const legacyNeighbor = result.shared_resource_neighbors.find(
      (n) => n.project_id === "legacy-core",
    );
    assert.deepEqual(legacyNeighbor?.shared_on, [
      { category: "business_group", value: "billing-pj" },
      { category: "database", value: "db-core" },
    ]);

    assert.ok(result.mermaid?.startsWith("flowchart LR"));
    assert.ok(result.mermaid?.includes("-->|generates_file|"));
    assert.ok(result.mermaid?.includes("-.->|must_run_before (implicit)|"));
  });

  it("handles cycles safely without infinite loops and respects maxDepth", () => {
    const kb = makeKb(
      [
        makeProject("svc-a"),
        makeProject("svc-b"),
        makeProject("svc-c"),
        makeProject("svc-d"),
      ],
      [
        { from: "svc-a", to: "svc-b", relation: "calls_api", kind: "hard" },
        { from: "svc-b", to: "svc-c", relation: "calls_api", kind: "hard" },
        { from: "svc-c", to: "svc-a", relation: "calls_api", kind: "hard" },
        { from: "svc-c", to: "svc-d", relation: "triggers", kind: "hard" },
      ],
    );

    const depth1 = analyzeImpact(kb, {
      targetId: "svc-a",
      maxDepth: 1,
      includeMermaid: false,
    });
    assert.equal(depth1.mermaid, undefined);
    assert.deepEqual(
      depth1.downstream.hard.map((h) => h.project_id),
      ["svc-b"],
    );
    assert.deepEqual(
      depth1.upstream.hard.map((h) => h.project_id),
      ["svc-c"],
    );

    const depth3 = analyzeImpact(kb, { targetId: "svc-a", maxDepth: 3 });
    assert.deepEqual(
      depth3.downstream.hard.map((h) => `${h.project_id}@${h.depth}`),
      ["svc-b@1", "svc-c@2", "svc-d@3"],
    );
  });

  it("throws when targetId does not exist", () => {
    const kb = makeKb([makeProject("svc-a")], []);
    assert.throws(
      () => analyzeImpact(kb, { targetId: "unknown-id" }),
      /Project not found/,
    );
  });

  it("preserves parallel hard and implicit edges and diamond paths without dropping implicit reasons", () => {
    const kb = makeKb(
      [
        makeProject("svc-a"),
        makeProject("svc-b", {
          shared_resources: {
            servers: ["srv-1", "srv-1"],
            databases: [],
            folders: [],
          },
        }),
        makeProject("svc-c"),
      ],
      [
        { from: "svc-a", to: "svc-b", relation: "calls_api", kind: "hard" },
        {
          from: "svc-a",
          to: "svc-b",
          relation: "co_changed_with",
          kind: "implicit",
          reason: "Shared business rule",
        },
        { from: "svc-a", to: "svc-c", relation: "triggers", kind: "hard" },
        {
          from: "svc-c",
          to: "svc-b",
          relation: "must_run_before",
          kind: "implicit",
          reason: "Diamond implicit order",
        },
      ],
    );

    const res = analyzeImpact(kb, { targetId: "svc-a", maxDepth: 2 });
    assert.equal(res.downstream.hard.length, 2);
    assert.equal(res.downstream.implicit.length, 2);
    assert.ok(
      res.downstream.implicit.some((h) => h.reason === "Shared business rule"),
    );
    assert.ok(
      res.downstream.implicit.some(
        (h) => h.reason === "Diamond implicit order",
      ),
    );
    assert.ok(res.mermaid?.includes("-.->|co_changed_with (implicit)|"));
    assert.ok(res.mermaid?.includes("-.->|must_run_before (implicit)|"));
  });

  it("produces deterministic Mermaid output regardless of edge input order", () => {
    const kb1 = makeKb(
      [makeProject("a-1"), makeProject("b-2"), makeProject("c-3")],
      [
        { from: "a-1", to: "c-3", relation: "calls_api", kind: "hard" },
        { from: "a-1", to: "b-2", relation: "triggers", kind: "hard" },
      ],
    );
    const kb2 = makeKb(
      [makeProject("c-3"), makeProject("a-1"), makeProject("b-2")],
      [
        { from: "a-1", to: "b-2", relation: "triggers", kind: "hard" },
        { from: "a-1", to: "c-3", relation: "calls_api", kind: "hard" },
      ],
    );

    assert.equal(
      analyzeImpact(kb1, { targetId: "a-1" }).mermaid,
      analyzeImpact(kb2, { targetId: "a-1" }).mermaid,
    );
  });
});
