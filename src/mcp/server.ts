import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { KnowledgeBase } from "../core/loader.js";
import { registerPrompts } from "./prompts.js";
import { registerResources } from "./resources.js";
import { registerTools } from "./tools.js";

export interface CreateMcpServerOptions {
  name?: string;
  version?: string;
  now?: () => Date;
}

export function createMcpServer(
  kb: KnowledgeBase,
  options: CreateMcpServerOptions = {},
): McpServer {
  const server = new McpServer({
    name: options.name ?? "eng-context-mcp",
    version: options.version ?? "0.1.0",
  });

  registerResources(server, kb, { now: options.now });
  registerTools(server, kb, { now: options.now });
  registerPrompts(server, kb);

  return server;
}

