#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { runInitCli } from "./cli/init.js";
import { KnowledgeValidationError, loadKnowledgeDir } from "./core/loader.js";
import { createMcpServer } from "./mcp/server.js";

function parseKnowledgeDirArg(argv: string[]): string | null {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--knowledge-dir") {
      return argv[i + 1] ?? null;
    }
    if (arg.startsWith("--knowledge-dir=")) {
      return arg.slice("--knowledge-dir=".length) || null;
    }
  }
  return null;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args[0] === "init") {
    const result = runInitCli(args.slice(1));
    if (result.stdout) {
      process.stdout.write(`${result.stdout}\n`);
    }
    if (result.stderr) {
      process.stderr.write(`${result.stderr}\n`);
    }
    process.exit(result.exitCode);
  }

  const knowledgeDir = parseKnowledgeDirArg(args);
  if (!knowledgeDir) {
    console.error(
      "Usage:\n  eng-context-mcp --knowledge-dir <path-to-knowledge-repo>\n  eng-context-mcp init <target-dir> [--with-demo] [--force]",
    );
    process.exit(1);
  }

  let kb;
  try {
    kb = loadKnowledgeDir(knowledgeDir);
  } catch (err) {
    if (err instanceof KnowledgeValidationError) {
      console.error(err.message);
    } else {
      console.error(
        `Failed to load knowledge directory: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    process.exit(1);
  }

  const server = createMcpServer(kb);
  const transport = new StdioServerTransport();
  await server.connect(transport);

  console.error(
    `eng-context-mcp ready (stdio, read-only) | projects=${kb.projects.length} dependencies=${kb.dependencies.length} incidents=${kb.incidents.length} skills=${kb.skills.length}`,
  );
}

main().catch((err) => {
  console.error(
    `Fatal error: ${err instanceof Error ? err.message : String(err)}`,
  );
  process.exit(1);
});

