# Architecture

- **Last Updated:** `2026-12-23`

## Tech Stack
- **Language / Runtime:** TypeScript / Node.js (local: `v26.15.0`, compatível com Node LTS moderno)
- **Frameworks / Core Libraries:** `@modelcontextprotocol/sdk`, `zod`, `yaml`
- **Storage / Persistence:** Nenhum banco de dados — leitura local *read-only* de arquivos YAML em `--knowledge-dir` (GitOps)
- **Testing Stack:** Node native test runner (`node:test` + `node:assert/strict`) sobre `dist-test/` (`tsconfig.test.json`) + testes de contrato MCP via `InMemoryTransport` (`ADR-0001`).

## High-Level Structure
O projeto separa estritamente o **Core Engine** (puro e independente de protocolo) da camada **MCP** e dos **Entrypoints**:

1. **`src/core/` (Domain & Engine):**
   - `schemas.ts`: contratos Zod (`schema_version: 1`) para projetos, dependências, incidentes e skills.
   - `loader.ts`: leitura e validação determinística do `--knowledge-dir` + cálculo de `freshness`.
   - `graph.ts`: travessia *upstream*/*downstream* com `maxDepth`, detecção de acoplamento implícito (`shared_resources`, `business_group`) e geração de Mermaid.
   - `incidents.ts`: busca determinística de incidentes conhecidos com `limit`.
   - `skills.ts`: recomendação de skills por projeto, stack e etapa SDLC.
2. **`src/mcp/` (Protocol Layer):**
   - `server.ts`: fábrica do `McpServer` independente de transporte (reutilizada por `stdio` em produção e `InMemoryTransport` nos testes).
   - `resources.ts`, `tools.ts`, `prompts.ts`: registro das primitivas MCP enxutas.
3. **`src/cli/` & `src/index.ts` (Entrypoints):**
   - `src/index.ts`: entrypoint `stdio` recebendo `--knowledge-dir <path>`.
   - `src/cli/validate.ts`: CLI de validação para pipelines de CI.

## Key Integrations & External Dependencies
- **Clientes MCP:** VS Code (GitHub Copilot), Antigravity, Claude Desktop via transporte `stdio` (JSON-RPC 2.0).
- **Zero dependências externas de rede/infra** em runtime e testes.

## Quality & Testability Principles
- Toda regra de negócio (grafo, frescor, acoplamento implícito, busca, recomendação) é pura e testável via **AI-TDD** sem I/O ou com fixtures locais.
- A fábrica `createMcpServer(...)` permite testes de contrato MCP de ponta a ponta usando `InMemoryTransport` do `@modelcontextprotocol/sdk`, validando schemas de entrada/saída, URIs, erros e prompts reais.

## Architectural Decisions (ADRs)
- [ADR-0001: Minimal Artifactory-Friendly Stack and Native Test Runner](../adr/0001-minimal-mcp-architecture-and-native-tests.md)
