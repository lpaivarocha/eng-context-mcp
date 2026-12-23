# eng-context-mcp

Read-only GitOps MCP server for shared engineering knowledge: service catalog, dependency impact graphs, known incidents, and SDLC skills.

## Destaques
- **100% Read-Only + GitOps:** toda atualização na base de conhecimento entra via Pull Request + validação de schema no CI.
- **Artifactory-Friendly:** mínimo absoluto de dependências (`@modelcontextprotocol/sdk`, `zod`, `yaml` em runtime; `typescript` e `@types/node` em dev; testes nativos via `node:test`). Zero DB, zero Docker, zero rede externa.
- **Economia de Tokens:** superfície enxuta com **5 Resources**, **4 Tools** determinísticas e **4 Prompts**; travessia de grafo e Mermaid computados localmente.
- **Transparência de Validade:** indicador `fresh` (`<= 90d`) / `stale` (`> 90d`) / `unknown` baseado em `last_verified_at`.
- **Testes de Contrato MCP Reais:** cobertura ponta a ponta via `InMemoryTransport` + `Client` oficial do SDK.

## Quickstart

```bash
npm install
npm run build
npm test
npm run validate -- examples/demo-enterprise
```

*(No Windows PowerShell com restrição de ExecutionPolicy, use `npm.cmd` no lugar de `npm`.)*

### Inicializando um novo `knowledge-repo` (`init`)
```bash
# Estrutura mínima válida (com README + workflow de CI)
node dist/cli/init.js ./meu-knowledge-repo
# ou via npm script / binários:
npm run init -- ./meu-knowledge-repo
npx eng-context-mcp init ./meu-knowledge-repo
npx eng-context-init ./meu-knowledge-repo

# Com o dataset completo de demonstração (demo-enterprise):
node dist/cli/init.js ./meu-knowledge-repo --with-demo

# Para sobrescrever arquivos já existentes explicitamente:
node dist/cli/init.js ./meu-knowledge-repo --force
```

### Validando um repositório de conhecimento no CI
```bash
node dist/cli/validate.js <caminho-do-knowledge-repo>
# ou via npm script / binário instalado (ex.: Artifactory):
npm run validate -- examples/demo-enterprise
npx eng-context-validate examples/demo-enterprise
```

### Executando o servidor MCP (`stdio`)
```bash
node dist/index.js --knowledge-dir examples/demo-enterprise
```

### Integração no VS Code / GitHub Copilot
Copie [.vscode/mcp.json.example](.vscode/mcp.json.example) para `.vscode/mcp.json` e ajuste o caminho de `--knowledge-dir` para o seu clone local de conhecimento.

## Superfície MCP
- **Resources:** `eng://catalog/projects`, `eng://projects/{id}`, `eng://dependencies/graph`, `eng://skills/catalog`, `eng://schemas/{type}`
- **Tools (Read-Only):** `analyze_impact`, `search_known_incidents`, `recommend_skills`, `get_project_context`
- **Prompts:** `onboard-project`, `triage-incident`, `pre-mep-impact-check`, `draft-incident-record`

## Documentação & Skill Complementar
- Arquitetura completa: [docs/blueprint.md](docs/blueprint.md)
- Visão e arquitetura viva: [docs/project/overview.md](docs/project/overview.md), [docs/project/architecture.md](docs/project/architecture.md), [docs/project/codebase-map.md](docs/project/codebase-map.md)
- ADRs: [docs/adr/0001-minimal-mcp-architecture-and-native-tests.md](docs/adr/0001-minimal-mcp-architecture-and-native-tests.md)
- Skill GitOps para catalogar repositórios: [skills/catalog-repository/SKILL.md](skills/catalog-repository/SKILL.md)
