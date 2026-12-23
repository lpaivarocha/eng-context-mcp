# Codebase Map

> **Regra de Economia de Tokens:** mantenha este arquivo abaixo de **150 linhas**. Atualize apenas quando a estrutura principal, entrypoints ou comandos mudarem.

- **Last Updated:** `2026-12-23`
- **Stack:** TypeScript / Node.js (ESM), `@modelcontextprotocol/sdk`, `zod`, `yaml`, `node:test`

## Directory Layout
```text
eng-context-mcp/
├── src/
│   ├── core/                  # schemas, loader (+ freshness), graph (+ Mermaid), incidents, skills
│   ├── mcp/                   # server factory + 5 resources, 4 tools, 4 prompts
│   ├── cli/                   # init.ts (scaffolder) e validate.ts (CI validator)
│   └── index.ts               # Entrypoint MCP stdio (--knowledge-dir) e subcomando init
├── tests/
│   ├── core/                  # Testes unitários do Core Engine
│   ├── mcp/                   # Testes de contrato MCP reais via InMemoryTransport
│   └── cli/                   # Testes de integração das CLIs init e validate
├── examples/demo-enterprise/  # Dataset fictício realista (5 projetos, 4 deps, 2 incidentes, 4 skills)
├── skills/catalog-repository/ # Skill GitOps de catalogação de repositórios
├── .vscode/mcp.json.example   # Configuração pronta para VS Code / Copilot
└── docs/                      # blueprint.md, project/, adr/
```

## Key Entrypoints
- `src/index.ts` → `dist/index.js` — Entrypoint MCP `stdio` (`--knowledge-dir <path>`) e roteador de `init`.
- `src/mcp/server.ts` — Fábrica `createMcpServer(kb, options)` agnóstica de transporte.
- `src/cli/init.ts` → `dist/cli/init.js` — CLI `init` para gerar novo `knowledge-repo` (`--with-demo`, `--force`).
- `src/cli/validate.ts` → `dist/cli/validate.js` — CLI de validação para CI.

## Core Modules
| Module / Path | Responsibility | Key Files |
| :--- | :--- | :--- |
| `src/core/` | Schemas Zod v1, loader *fail-fast* + `freshness`, grafo + Mermaid, incidentes, skills | `schemas.ts`, `loader.ts`, `graph.ts`, `incidents.ts`, `skills.ts` |
| `src/mcp/` | Superfície MCP enxuta (5 Resources, 4 Tools, 4 Prompts) | `server.ts`, `resources.ts`, `tools.ts`, `prompts.ts` |
| `tests/mcp/` | Testes de contrato MCP via `InMemoryTransport` + `Client` | `helpers.ts`, `resources.test.ts`, `tools.test.ts`, `prompts.test.ts` |

## Fast Commands (Token-Friendly)
- **Build:** `npm.cmd run build`
- **Scoped Test:** `npm.cmd run build:test` seguido de `node --test dist-test/tests/<area>/<file>.test.js`
- **Full Test:** `npm.cmd test`
- **Init:** `npm.cmd run init -- <target-dir> [--with-demo] [--force]`
- **Validate:** `npm.cmd run validate -- examples/demo-enterprise`

## Known Hotspots / Gotchas
- No Windows PowerShell deste ambiente, usar `npm.cmd` (ExecutionPolicy bloqueia `npm.ps1`).
- Nunca usar `console.log` em `src/` (corrompe `stdout` JSON-RPC do transporte `stdio`).
- `dist/` contém apenas build de produção; `dist-test/` contém build de testes (ambos no `.gitignore`).
