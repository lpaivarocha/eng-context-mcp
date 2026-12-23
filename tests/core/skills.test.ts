import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { recommendSkills } from "../../src/core/skills.js";
import type { KnowledgeBase } from "../../src/core/loader.js";
import type { Project, SkillEntry } from "../../src/core/schemas.js";

function makeKb(projects: Project[], skills: SkillEntry[]): KnowledgeBase {
  return {
    rootDir: "/virtual",
    projects,
    projectsById: new Map(projects.map((p) => [p.id, p])),
    dependencies: [],
    incidents: [],
    skills,
  };
}

describe("recommendSkills", () => {
  const projects: Project[] = [
    {
      schema_version: 1,
      id: "batch-fechamento-01",
      name: "Batch Fechamento",
      type: "batch",
      domain: "Financeiro",
      owner: "squad-core",
      business_summary: "Consolida lancamentos.",
      tech: {
        stack: ["Java 17", "Spring Batch", "Control-M"],
      },
      critical_notes: [],
    },
  ];

  const skills: SkillEntry[] = [
    {
      id: "pre-mep-batch-check",
      title: "Checklist Pre-MEP Control-M",
      sdlc_stages: ["mep", "post-mep"],
      project_types: ["batch", "legacy"],
      stacks: ["Control-M"],
      summary: "Valida janelas e rollback.",
      reference: "docs/skills/pre-mep-batch-check.md",
    },
    {
      id: "api-contract-review",
      title: "Revisao de Contrato OpenAPI",
      sdlc_stages: ["refinement", "dev"],
      project_types: ["api"],
      stacks: ["OpenAPI", "Node.js"],
      summary: "Checa breaking changes.",
      reference: "docs/skills/api-contract-review.md",
    },
  ];

  it("recommends skills matching projectId and SDLC stage", () => {
    const kb = makeKb(projects, skills);
    const res = recommendSkills(kb, {
      projectId: "batch-fechamento-01",
      stage: "mep",
    });
    assert.equal(res.total_matches, 1);
    assert.equal(res.results[0].id, "pre-mep-batch-check");
    assert.ok(res.results[0].match_reasons.includes("stage:mep"));
    assert.ok(res.results[0].match_reasons.includes("project_type:batch"));
  });

  it("filters by stack case-insensitively without substring false positives", () => {
    const kb = makeKb(projects, [
      ...skills,
      {
        id: "java-tuning",
        title: "Java Tuning",
        sdlc_stages: ["dev"],
        project_types: ["api"],
        stacks: ["Java 17"],
        summary: "JVM tuning.",
        reference: "docs/skills/java-tuning.md",
      },
      {
        id: "js-lint",
        title: "JS Lint",
        sdlc_stages: ["dev"],
        project_types: ["frontend"],
        stacks: ["JavaScript"],
        summary: "JS rules.",
        reference: "docs/skills/js-lint.md",
      },
    ]);

    const openapi = recommendSkills(kb, { stack: "openapi" });
    assert.equal(openapi.total_matches, 1);
    assert.equal(openapi.results[0].id, "api-contract-review");

    const javaOnly = recommendSkills(kb, { stack: "Java" });
    assert.deepEqual(
      javaOnly.results.map((r) => r.id),
      ["java-tuning"],
    );

    const singleChar = recommendSkills(kb, { stack: "C" });
    assert.equal(singleChar.total_matches, 0);

    const blankStack = recommendSkills(kb, { stack: "   " });
    assert.equal(blankStack.total_matches, 0);
  });

  it("returns empty results when filters match nothing", () => {
    const kb = makeKb(projects, skills);
    const res = recommendSkills(kb, { stage: "incident" });
    assert.equal(res.total_matches, 0);
    assert.deepEqual(res.results, []);
  });

  it("throws when projectId does not exist", () => {
    const kb = makeKb(projects, skills);
    assert.throws(
      () => recommendSkills(kb, { projectId: "missing-proj" }),
      /Project not found/,
    );
  });
});
