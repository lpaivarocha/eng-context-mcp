# Project Rules (`AGENTS.md`)

> Este arquivo define o contexto específico do repositório `eng-context-mcp` e complementa as regras globais do `ai-sdd-flow`.

## Project Identity
- **Project Name:** `eng-context-mcp`
- **Primary Stack:** TypeScript / Node.js (ESM), `@modelcontextprotocol/sdk`, `zod`, `yaml`
- **Architecture Style:** Modular Read-Only MCP Server (Core Engine desacoplado da camada de transporte MCP)

## Essential Commands
> *Nota (Windows PowerShell): caso a ExecutionPolicy bloqueie `npm.ps1`, use `npm.cmd`.*
- **Install:** `npm.cmd install`
- **Build:** `npm.cmd run build`
- **Build Tests:** `npm.cmd run build:test`
- **Test (Full):** `npm.cmd test`
- **Test (Scoped):** `node --test dist-test/tests/<area>/<file>.test.js`
- **Validate Knowledge Dir:** `npm.cmd run validate -- examples/demo-enterprise`

## Project Conventions
- Código, variáveis, schemas, commits e identificadores em **Inglês**; documentação, planos e explicações em **Português (PT-BR)**.
- Leia `docs/project/codebase-map.md` antes de explorar múltiplos diretórios.
- Trabalhos em andamento ficam em `.ai-works/<YYYYMMDD-slug>/` (não versionado no Git).

## Local Guardrails
- **100% Read-Only:** o servidor MCP nunca escreve nem modifica arquivos do `--knowledge-dir`.
- **Zero Dado Sensível:** nenhum dado corporativo real, PII, credencial ou URL interna real no repositório ou nos exemplos.
- **Artifactory-Friendly:** manter dependências no mínimo absoluto (`@modelcontextprotocol/sdk`, `zod`, `yaml` em runtime; `typescript`, `@types/node` em dev); evitar toolchains pesadas ou rede externa em testes.
- **Testes de Contrato MCP Reais:** toda primitiva MCP (`Resources`, `Tools`, `Prompts`) deve ser coberta via `InMemoryTransport` (sem mocks da camada de protocolo).
- **Canal `stdio` Limpo:** nunca usar `console.log` em `src/`; logs operacionais devem ir exclusivamente para `stderr`.
