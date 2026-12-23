#!/usr/bin/env node
import path from "node:path";
import { pathToFileURL } from "node:url";
import { KnowledgeValidationError, loadKnowledgeDir } from "../core/loader.js";

export interface ValidateCliResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export function runValidateCli(args: string[]): ValidateCliResult {
  const targetDir = args.find((arg) => !arg.startsWith("-"));
  if (!targetDir) {
    return {
      exitCode: 1,
      stdout: "",
      stderr: "Usage: npm run validate -- <path-to-knowledge-dir>",
    };
  }

  try {
    const kb = loadKnowledgeDir(targetDir);
    return {
      exitCode: 0,
      stdout: [
        `VALID knowledge directory: ${kb.rootDir}`,
        `  projects:     ${kb.projects.length}`,
        `  dependencies: ${kb.dependencies.length}`,
        `  incidents:    ${kb.incidents.length}`,
        `  skills:       ${kb.skills.length}`,
      ].join("\n"),
      stderr: "",
    };
  } catch (err) {
    const message =
      err instanceof KnowledgeValidationError
        ? err.message
        : `Validation failed: ${err instanceof Error ? err.message : String(err)}`;
    return {
      exitCode: 1,
      stdout: "",
      stderr: message,
    };
  }
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectExecution) {
  const result = runValidateCli(process.argv.slice(2));
  if (result.stdout) {
    process.stdout.write(`${result.stdout}\n`);
  }
  if (result.stderr) {
    process.stderr.write(`${result.stderr}\n`);
  }
  process.exit(result.exitCode);
}
