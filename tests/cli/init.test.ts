import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parse as parseYaml } from "yaml";

import { runInitCli } from "../../src/cli/init.js";
import { runValidateCli } from "../../src/cli/validate.js";

function createTempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe("CLI init", () => {
  it("scaffolds a minimal valid knowledge-repo (including nested target dir and valid CI YAML) that passes validate", () => {
    const parent = createTempDir("eng-context-init-min-");
    const dir = path.join(parent, "nested", "knowledge-repo");
    try {
      const initResult = runInitCli([dir]);
      assert.equal(initResult.exitCode, 0, initResult.stderr);
      assert.ok(initResult.stdout.includes("Initialized knowledge repository"));

      const expectedFiles = [
        "projects/example-service.yaml",
        "dependencies.yaml",
        "incidents/inc-example-001.yaml",
        "skills/catalog.yaml",
        "README.md",
        ".github/workflows/validate-knowledge.yml",
      ];
      for (const rel of expectedFiles) {
        assert.ok(
          fs.existsSync(path.join(dir, rel)),
          `Expected file to exist: ${rel}`,
        );
      }

      const workflowRaw = fs.readFileSync(
        path.join(dir, ".github/workflows/validate-knowledge.yml"),
        "utf8",
      );
      const workflow = parseYaml(workflowRaw) as {
        permissions?: { contents?: string };
        jobs?: Record<string, unknown>;
      };
      assert.equal(workflow.permissions?.contents, "read");
      assert.ok(workflow.jobs?.validate);

      const validateResult = runValidateCli([dir]);
      assert.equal(validateResult.exitCode, 0, validateResult.stderr);
      assert.ok(validateResult.stdout.includes("projects:     1"));
      assert.ok(validateResult.stdout.includes("dependencies: 0"));
      assert.ok(validateResult.stdout.includes("incidents:    1"));
      assert.ok(validateResult.stdout.includes("skills:       1"));
    } finally {
      fs.rmSync(parent, { recursive: true, force: true });
    }
  });

  it("scaffolds the full demo-enterprise dataset with --with-demo and passes validate", () => {
    const dir = createTempDir("eng-context-init-demo-");
    try {
      const initResult = runInitCli([dir, "--with-demo"]);
      assert.equal(initResult.exitCode, 0, initResult.stderr);

      assert.ok(fs.existsSync(path.join(dir, "README.md")));
      assert.ok(
        fs.existsSync(
          path.join(dir, ".github/workflows/validate-knowledge.yml"),
        ),
      );

      const validateResult = runValidateCli([dir]);
      assert.equal(validateResult.exitCode, 0, validateResult.stderr);
      assert.ok(validateResult.stdout.includes("projects:     5"));
      assert.ok(validateResult.stdout.includes("dependencies: 4"));
      assert.ok(validateResult.stdout.includes("incidents:    2"));
      assert.ok(validateResult.stdout.includes("skills:       4"));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("aborts atomically on partial conflict without --force and overwrites cleanly with --force", () => {
    const dir = createTempDir("eng-context-init-force-");
    try {
      const readmePath = path.join(dir, "README.md");
      fs.writeFileSync(readmePath, "# Custom Sentinel Content\n", "utf8");

      const blocked = runInitCli([dir]);
      assert.equal(blocked.exitCode, 1);
      assert.ok(blocked.stderr.includes("- README.md"));
      assert.ok(blocked.stderr.includes("--force"));
      assert.equal(
        fs.readFileSync(readmePath, "utf8"),
        "# Custom Sentinel Content\n",
      );
      assert.equal(
        fs.existsSync(path.join(dir, "projects", "example-service.yaml")),
        false,
      );

      const forced = runInitCli([dir, "--force"]);
      assert.equal(forced.exitCode, 0, forced.stderr);
      assert.ok(
        fs
          .readFileSync(readmePath, "utf8")
          .includes("# Engineering Knowledge Repository"),
      );

      const validateResult = runValidateCli([dir]);
      assert.equal(validateResult.exitCode, 0, validateResult.stderr);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails with exit code 1 on missing target-dir, extra args, unknown flags, or file target", () => {
    const missing = runInitCli([]);
    assert.equal(missing.exitCode, 1);
    assert.ok(missing.stderr.includes("Usage:"));

    const unknown = runInitCli(["/tmp/whatever", "--unknown-flag"]);
    assert.equal(unknown.exitCode, 1);
    assert.ok(unknown.stderr.includes("Unknown option"));

    const extra = runInitCli(["/tmp/a", "/tmp/b"]);
    assert.equal(extra.exitCode, 1);
    assert.ok(extra.stderr.includes("Unexpected argument"));

    const dir = createTempDir("eng-context-init-file-");
    try {
      const fileTarget = path.join(dir, "not-a-dir");
      fs.writeFileSync(fileTarget, "hello", "utf8");
      const fileResult = runInitCli([fileTarget]);
      assert.equal(fileResult.exitCode, 1);
      assert.ok(fileResult.stderr.includes("not a directory"));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("supports subprocess execution via dist-test init.js and index.js init", () => {
    const initEntry = path.resolve(
      process.cwd(),
      "dist-test",
      "src",
      "cli",
      "init.js",
    );
    const indexEntry = path.resolve(process.cwd(), "dist-test", "src", "index.js");
    const validateEntry = path.resolve(
      process.cwd(),
      "dist-test",
      "src",
      "cli",
      "validate.js",
    );

    const dir1 = createTempDir("eng-context-init-sub1-");
    const dir2 = createTempDir("eng-context-init-sub2-");
    try {
      const r1 = spawnSync(process.execPath, [initEntry, dir1], {
        encoding: "utf8",
      });
      assert.equal(r1.status, 0, r1.stderr);
      const v1 = spawnSync(process.execPath, [validateEntry, dir1], {
        encoding: "utf8",
      });
      assert.equal(v1.status, 0, v1.stderr);

      const r2 = spawnSync(
        process.execPath,
        [indexEntry, "init", dir2, "--with-demo"],
        { encoding: "utf8" },
      );
      assert.equal(r2.status, 0, r2.stderr);
      const v2 = spawnSync(process.execPath, [validateEntry, dir2], {
        encoding: "utf8",
      });
      assert.equal(v2.status, 0, v2.stderr);
    } finally {
      fs.rmSync(dir1, { recursive: true, force: true });
      fs.rmSync(dir2, { recursive: true, force: true });
    }
  });
});
