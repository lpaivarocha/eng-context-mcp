# ADR-0001: Minimal Artifactory-Friendly Stack and Native Test Runner

- **Status:** `Accepted`
- **Date:** `2026-12-23`
- **Related Work:** `20261223-phase1-mvp`

## Context
O `eng-context-mcp` precisa funcionar tanto como portfólio público quanto como POC viável em ambientes corporativos restritos (ex.: bancos com Artifactory interno, sem acesso livre à internet e com auditoria de dependências). Além disso, toda a superfície MCP (`Resources`, `Tools`, `Prompts`) exige testes de contrato reais sem mocks da camada de protocolo.

## Decision
1. **Dependências de Runtime Mínimas:** usar apenas `@modelcontextprotocol/sdk`, `zod` e `yaml`. Zero banco de dados, zero Docker, zero rede externa.
2. **Toolchain de Build & Testes Nativa:** usar apenas `typescript` (`tsc`) e `@types/node` em `devDependencies`, executando testes unitários, de integração e de contrato MCP via runner nativo do Node (`node:test` + `node:assert/strict`) sobre `dist-test/` (`tsconfig.test.json`), mantendo `dist/` exclusivo para código de produção.
3. **Desacoplamento de Transporte:** isolar a montagem do servidor em `createMcpServer(knowledge, options)` (`src/mcp/server.ts`), conectada ao `StdioServerTransport` em `src/index.ts` e ao `InMemoryTransport` + `Client` nos testes de contrato (`tests/mcp/`).

## Alternatives Considered
1. **Vitest + tsx:** oferece execução direta de `.ts`, mas introduz dezenas de pacotes transitivos (Vite, Rollup, esbuild, tinypool), contrariando o princípio *Artifactory-friendly*.
2. **Mockar handlers de Tools/Resources diretamente:** evita instanciar o protocolo, mas deixa de validar serialização JSON-RPC, URIs de `ResourceTemplate`, schemas Zod do SDK e erros de contrato.

## Consequences
- **Positive:** instalação extremamente leve, zero lock-in de bundler/runner, testes determinísticos e validação real do protocolo MCP em memória.
- **Negative / Trade-offs:** exige compilação rápida via `tsc` antes de rodar `node --test` (resolvido via scripts `npm.cmd test` e `tsc -p tsconfig.test.json`).
