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

## Como Configurar nos Clientes MCP (Copilot, Antigravity e Claude)

Antes de configurar qualquer cliente, rode `npm install && npm run build` no clone local do `eng-context-mcp` para gerar `dist/index.js`.

### 1. VS Code / GitHub Copilot (`.vscode/mcp.json` — chave `"servers"`)
Para testar rapidamente **com o próprio repositório `eng-context-mcp` aberto**, copie [.vscode/mcp.json.example](.vscode/mcp.json.example) para `.vscode/mcp.json` (usa `${workspaceFolder}`):

```json
{
  "servers": {
    "eng-context-mcp": {
      "type": "stdio",
      "command": "node",
      "args": [
        "${workspaceFolder}/dist/index.js",
        "--knowledge-dir",
        "${workspaceFolder}/examples/demo-enterprise"
      ]
    }
  }
}
```

> **Atenção (`${workspaceFolder}` vs. caminho absoluto):** no VS Code, `${workspaceFolder}` sempre aponta para a pasta aberta na janela atual. Se você abrir **outro projeto** (ex.: uma API ou frontend), `${workspaceFolder}/dist/index.js` não existirá lá dentro.
>
> **Para uso real em qualquer projeto:** use **caminhos absolutos fixos** para o `eng-context-mcp` e para o seu `knowledge-repo` na **configuração global de usuário do VS Code** (`Command Palette` → `MCP: Open User Configuration`). Assim o servidor fica disponível automaticamente em qualquer repositório que você abrir, sem precisar copiar `.vscode/mcp.json`:

```json
{
  "servers": {
    "eng-context-mcp": {
      "type": "stdio",
      "command": "node",
      "args": [
        "/caminho/absoluto/eng-context-mcp/dist/index.js",
        "--knowledge-dir",
        "/caminho/absoluto/meu-knowledge-repo"
      ]
    }
  }
}
```

*(No Windows, use barras normais, ex.: `"C:/projetos/eng-context-mcp/dist/index.js"`.)*

### 2. Antigravity (`~/.gemini/antigravity/mcp_config.json` — chave `"mcpServers"`)
Abra o menu **MCP Servers** ou edite `~/.gemini/antigravity/mcp_config.json`:

```json
{
  "mcpServers": {
    "eng-context-mcp": {
      "command": "node",
      "args": [
        "/caminho/absoluto/eng-context-mcp/dist/index.js",
        "--knowledge-dir",
        "/caminho/absoluto/meu-knowledge-repo"
      ]
    }
  }
}
```

### 3. Claude Desktop & Claude Code
- **Claude Desktop (`claude_desktop_config.json`):** utilize o mesmo bloco `"mcpServers"` exibido acima para o Antigravity.
- **Claude Code (CLI):**
  ```bash
  claude mcp add eng-context-mcp -- node /caminho/absoluto/eng-context-mcp/dist/index.js --knowledge-dir /caminho/absoluto/meu-knowledge-repo
  ```

## Superfície MCP
- **Resources:** `eng://catalog/projects`, `eng://projects/{id}`, `eng://dependencies/graph`, `eng://skills/catalog`, `eng://schemas/{type}`
- **Tools (Read-Only):** `analyze_impact`, `search_known_incidents`, `recommend_skills`, `get_project_context`
- **Prompts:** `onboard-project`, `triage-incident`, `pre-mep-impact-check`, `draft-incident-record`

## Documentação & Skill Complementar
- Arquitetura completa: [docs/blueprint.md](docs/blueprint.md)
- Visão e arquitetura viva: [docs/project/overview.md](docs/project/overview.md), [docs/project/architecture.md](docs/project/architecture.md), [docs/project/codebase-map.md](docs/project/codebase-map.md)
- ADRs: [docs/adr/0001-minimal-mcp-architecture-and-native-tests.md](docs/adr/0001-minimal-mcp-architecture-and-native-tests.md)
- Skill GitOps para catalogar repositórios: [skills/catalog-repository/SKILL.md](skills/catalog-repository/SKILL.md)
