import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { runValidateCli } from "../../src/cli/validate.js";

describe("CLI validate", () => {
  it("exits with code 0 on examples/demo-enterprise", () => {
    const demoDir = path.resolve(process.cwd(), "examples", "demo-enterprise");
    const result = runValidateCli([demoDir]);
    assert.equal(result.exitCode, 0, result.stderr);
    assert.ok(result.stdout.includes("VALID knowledge directory"));
    assert.ok(result.stdout.includes("projects:     5"));
    assert.ok(result.stdout.includes("dependencies: 4"));
    assert.ok(result.stdout.includes("incidents:    2"));
    assert.ok(result.stdout.includes("skills:       4"));
  });

  it("exits with code 1 when directory argument is missing", () => {
    const result = runValidateCli([]);
    assert.equal(result.exitCode, 1);
    assert.ok(result.stderr.includes("Usage:"));
  });

  it("exits with code 1 on invalid knowledge directory", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "eng-context-cli-"));
    try {
      fs.mkdirSync(path.join(dir, "projects"), { recursive: true });
      fs.writeFileSync(
        path.join(dir, "projects", "bad.yaml"),
        "schema_version: 99\nid: bad\n",
        "utf8",
      );
      const result = runValidateCli([dir]);
      assert.equal(result.exitCode, 1);
      assert.ok(result.stderr.includes("Knowledge validation failed"));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("exits with code 1 reporting exact file and field for duplicate incident/skill IDs", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "eng-context-cli-refs-"));
    try {
      fs.mkdirSync(path.join(dir, "projects"), { recursive: true });
      fs.mkdirSync(path.join(dir, "incidents"), { recursive: true });
      fs.mkdirSync(path.join(dir, "skills"), { recursive: true });

      fs.writeFileSync(
        path.join(dir, "projects", "a.yaml"),
        "schema_version: 1\nid: a\nname: A\ntype: api\ndomain: Core\nowner: sq\nbusiness_summary: A\n",
        "utf8",
      );
      const incDoc =
        'schema_version: 1\nid: inc-dup\ntitle: T\nsystems: ["a"]\nsymptoms: ["err"]\nroot_cause: rc\nresolution: res\nrecorded_at: "2026-12-01"\n';
      fs.writeFileSync(path.join(dir, "incidents", "1.yaml"), incDoc, "utf8");
      fs.writeFileSync(path.join(dir, "incidents", "2.yaml"), incDoc, "utf8");
      fs.writeFileSync(
        path.join(dir, "skills", "catalog.yaml"),
        [
          "schema_version: 1",
          "skills:",
          "  - id: sk-1",
          '    title: "S1"',
          '    summary: "s"',
          '    reference: "r"',
          "  - id: sk-1",
          '    title: "S2"',
          '    summary: "s"',
          '    reference: "r"',
        ].join("\n"),
        "utf8",
      );

      const result = runValidateCli([dir]);
      assert.equal(result.exitCode, 1);
      assert.ok(result.stderr.includes("[id]: Duplicate incident id"));
      assert.ok(result.stderr.includes("[skills.1.id]: Duplicate skill id"));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("runs compiled CLI via node subprocess with expected exit codes", () => {
    const cliEntry = path.resolve(
      process.cwd(),
      "dist-test",
      "src",
      "cli",
      "validate.js",
    );
    const demoDir = path.resolve(process.cwd(), "examples", "demo-enterprise");
    const okRun = spawnSync(process.execPath, [cliEntry, demoDir], {
      encoding: "utf8",
    });
    assert.equal(okRun.status, 0, okRun.stderr);
    assert.ok(okRun.stdout.includes("VALID knowledge directory"));

    const failRun = spawnSync(process.execPath, [cliEntry], {
      encoding: "utf8",
    });
    assert.equal(failRun.status, 1);
    assert.ok(failRun.stderr.includes("Usage:"));
  });
});
