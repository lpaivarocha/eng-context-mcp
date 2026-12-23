#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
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
  const knowledgeDir = parseKnowledgeDirArg(process.argv.slice(2));
  if (!knowledgeDir) {
    console.error(
      "Usage: eng-context-mcp --knowledge-dir <path-to-knowledge-repo>",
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

