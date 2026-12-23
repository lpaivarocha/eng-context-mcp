import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  calculateFreshness,
  KnowledgeValidationError,
  loadKnowledgeDir,
} from "../../src/core/loader.js";

function createTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "eng-context-loader-"));
}

function writeText(filePath: string, content: string): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, "utf8");
}

describe("calculateFreshness", () => {
  const fixedNow = new Date("2026-12-23T00:00:00Z");

  it("returns fresh when last_verified_at is within 90 days", () => {
    const result = calculateFreshness("2026-12-01", fixedNow);
    assert.equal(result.status, "fresh");
    assert.equal(result.days_since_verified, 22);
    assert.equal(result.last_verified_at, "2026-12-01");
  });

  it("returns fresh on exact 90-day boundary", () => {
    const result = calculateFreshness("2026-09-24", fixedNow);
    assert.equal(result.status, "fresh");
    assert.equal(result.days_since_verified, 90);
  });

  it("returns stale when last_verified_at is older than 90 days", () => {
    const result = calculateFreshness("2026-09-23", fixedNow);
    assert.equal(result.status, "stale");
    assert.equal(result.days_since_verified, 91);
  });

  it("returns unknown when last_verified_at is omitted, impossible calendar date, future date, or now is invalid", () => {
    const omitted = calculateFreshness(undefined, fixedNow);
    assert.equal(omitted.status, "unknown");
    assert.equal(omitted.days_since_verified, null);
    assert.equal(omitted.last_verified_at, null);

    const impossible = calculateFreshness("2026-02-30", fixedNow);
    assert.equal(impossible.status, "unknown");
    assert.equal(impossible.days_since_verified, null);

    const future = calculateFreshness("2026-12-31", fixedNow);
    assert.equal(future.status, "unknown");

    const invalidNow = calculateFreshness("2026-12-01", new Date("invalid"));
    assert.equal(invalidNow.status, "unknown");
  });
});

describe("loadKnowledgeDir", () => {
  it("loads a valid minimal directory when optional files/dirs are absent", () => {
    const dir = createTempDir();
    try {
      writeText(
        path.join(dir, "projects", "api-orders.yaml"),
        [
          "schema_version: 1",
          "id: api-orders",
          'name: "Orders API"',
          "type: api",
          'domain: "Commerce"',
          'owner: "squad-orders"',
          'business_summary: "Handles order lifecycle."',
        ].join("\n"),
      );

      const kb = loadKnowledgeDir(dir);
      assert.equal(kb.projects.length, 1);
      assert.equal(kb.projectsById.get("api-orders")?.name, "Orders API");
      assert.deepEqual(kb.dependencies, []);
      assert.deepEqual(kb.incidents, []);
      assert.deepEqual(kb.skills, []);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("loads projects, dependencies, incidents, and skills when all are valid", () => {
    const dir = createTempDir();
    try {
      writeText(
        path.join(dir, "projects", "api-a.yaml"),
        [
          "schema_version: 1",
          "id: api-a",
          'name: "API A"',
          "type: api",
          'domain: "Core"',
          'owner: "squad-a"',
          'last_verified_at: "2026-12-20"',
          'business_summary: "Service A"',
        ].join("\n"),
      );
      writeText(
        path.join(dir, "projects", "batch-b.yaml"),
        [
          "schema_version: 1",
          "id: batch-b",
          'name: "Batch B"',
          "type: batch",
          'domain: "Core"',
          'owner: "squad-b"',
          'business_summary: "Batch B"',
        ].join("\n"),
      );
      writeText(
        path.join(dir, "dependencies.yaml"),
        [
          "schema_version: 1",
          "dependencies:",
          "  - from: api-a",
          "    to: batch-b",
          "    relation: generates_file",
          "    kind: hard",
        ].join("\n"),
      );
      writeText(
        path.join(dir, "incidents", "inc-1.yaml"),
        [
          "schema_version: 1",
          "id: inc-1",
          'title: "Job failure"',
          'systems: ["batch-b"]',
          'symptoms: ["Exit 137"]',
          'root_cause: "Memory spike"',
          'resolution: "Rerun step 2"',
          'recorded_at: "2026-11-10"',
        ].join("\n"),
      );
      writeText(
        path.join(dir, "skills", "catalog.yaml"),
        [
          "schema_version: 1",
          "skills:",
          "  - id: pre-mep",
          '    title: "Pre-MEP Checklist"',
          '    sdlc_stages: ["mep"]',
          '    project_types: ["batch"]',
          '    stacks: ["Control-M"]',
          '    summary: "Check batch windows"',
          '    reference: "docs/skills/pre-mep.md"',
        ].join("\n"),
      );

      const kb = loadKnowledgeDir(dir);
      assert.equal(kb.projects.length, 2);
      assert.equal(kb.dependencies.length, 1);
      assert.equal(kb.incidents.length, 1);
      assert.equal(kb.skills.length, 1);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails fast when projects directory is missing", () => {
    const dir = createTempDir();
    try {
      assert.throws(() => loadKnowledgeDir(dir), KnowledgeValidationError);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails fast on truly malformed YAML syntax, schema violation, or implicit edge without reason", () => {
    const dir = createTempDir();
    try {
      writeText(
        path.join(dir, "projects", "broken.yaml"),
        "schema_version: 1\nid: [unterminated\n",
      );
      assert.throws(() => loadKnowledgeDir(dir), KnowledgeValidationError);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }

    const dir2 = createTempDir();
    try {
      writeText(
        path.join(dir2, "projects", "a.yaml"),
        "schema_version: 1\nid: a\nname: A\ntype: api\ndomain: Core\nowner: sq\nbusiness_summary: A\n",
      );
      writeText(
        path.join(dir2, "projects", "b.yaml"),
        "schema_version: 1\nid: b\nname: B\ntype: api\ndomain: Core\nowner: sq\nbusiness_summary: B\n",
      );
      writeText(
        path.join(dir2, "dependencies.yaml"),
        "schema_version: 1\ndependencies:\n  - from: a\n    to: b\n    relation: must_run_before\n    kind: implicit\n",
      );
      assert.throws(
        () => loadKnowledgeDir(dir2),
        (err: unknown) =>
          err instanceof KnowledgeValidationError &&
          err.message.includes("reason"),
      );
    } finally {
      fs.rmSync(dir2, { recursive: true, force: true });
    }
  });

  it("fails fast on duplicate project IDs", () => {
    const dir = createTempDir();
    try {
      const yamlDoc = [
        "schema_version: 1",
        "id: dup-id",
        'name: "Dup"',
        "type: api",
        'domain: "Core"',
        'owner: "squad"',
        'business_summary: "Dup project"',
      ].join("\n");
      writeText(path.join(dir, "projects", "a.yaml"), yamlDoc);
      writeText(path.join(dir, "projects", "b.yaml"), yamlDoc);

      assert.throws(
        () => loadKnowledgeDir(dir),
        (err: unknown) =>
          err instanceof KnowledgeValidationError &&
          err.message.includes("dup-id"),
      );
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails fast on dangling dependency references", () => {
    const dir = createTempDir();
    try {
      writeText(
        path.join(dir, "projects", "api-a.yaml"),
        [
          "schema_version: 1",
          "id: api-a",
          'name: "API A"',
          "type: api",
          'domain: "Core"',
          'owner: "squad-a"',
          'business_summary: "Service A"',
        ].join("\n"),
      );
      writeText(
        path.join(dir, "dependencies.yaml"),
        [
          "schema_version: 1",
          "dependencies:",
          "  - from: api-a",
          "    to: missing-service",
          "    relation: calls_api",
          "    kind: hard",
        ].join("\n"),
      );

      assert.throws(
        () => loadKnowledgeDir(dir),
        (err: unknown) =>
          err instanceof KnowledgeValidationError &&
          err.message.includes("missing-service"),
      );
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails fast on dangling incident system references", () => {
    const dir = createTempDir();
    try {
      writeText(
        path.join(dir, "projects", "api-a.yaml"),
        [
          "schema_version: 1",
          "id: api-a",
          'name: "API A"',
          "type: api",
          'domain: "Core"',
          'owner: "squad-a"',
          'business_summary: "Service A"',
        ].join("\n"),
      );
      writeText(
        path.join(dir, "incidents", "inc-bad.yaml"),
        [
          "schema_version: 1",
          "id: inc-bad",
          'title: "Bad ref"',
          'systems: ["ghost-system"]',
          'symptoms: ["500"]',
          'root_cause: "Unknown"',
          'resolution: "Restart"',
          'recorded_at: "2026-11-01"',
        ].join("\n"),
      );

      assert.throws(
        () => loadKnowledgeDir(dir),
        (err: unknown) =>
          err instanceof KnowledgeValidationError &&
          err.message.includes("ghost-system"),
      );
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
