---
name: catalog-repository
description: >-
  Inspeciona um repositorio de codigo real e gera rascunhos padronizados (projects/<id>.yaml e diff de dependencies.yaml) prontos para PR no repositorio de conhecimento GitOps do eng-context-mcp.
---

# Skill: `catalog-repository`

## Objetivo
Eliminar a friccao de cadastro e manutencao de sistemas no repositorio de conhecimento GitOps consumido pelo `eng-context-mcp`, garantindo **evidencia real**, **zero dado sensivel** e **validacao de schema antes do Pull Request**.

## Guardrails Obrigatorios
- **Nunca invente informacoes humanas ou tribais:** se `owner`, `business_group`, janelas de batch ou dependencias `implicit` nao estiverem comprovadas no codigo, marque explicitamente como `"TODO (confirmar com o time)"`.
- **Zero Dado Sensivel:** nunca inclua credenciais, tokens, PII, IPs privados sensiveis ou segredos no YAML gerado.
- **Somente Leitura no MCP:** o `eng-context-mcp` e *read-only*; toda atualizacao entra via **Git Pull Request + revisao humana**.

## Passo a Passo

### 1. Consultar Contrato e Catalogo Atual no MCP
Antes de inspecionar o repositorio alvo:
1. Leia `eng://schemas/project` e `eng://schemas/dependencies` no `eng-context-mcp` para seguir o contrato `schema_version: 1`.
2. Leia `eng://catalog/projects` para verificar IDs existentes (evitar colisoes e reutilizar nomes canonicos nas dependencias).

### 2. Inspecionar Evidencias Reais no Repositorio Alvo
Colecte apenas fatos comprovaveis em arquivos reais, registrando `arquivo:linha`:
- **Stack, Runtime e Build:** `README.md`, `package.json`, `pom.xml`, `build.gradle`, `.nvmrc`, `Dockerfile`.
- **CI/CD e Qualidade:** `.github/workflows/*`, `azure-pipelines.yml`, `Jenkinsfile`, `sonar-project.properties`.
- **Dependencias Candidatas e Recursos Compartilhados:** arquivos de configuracao (`application*.yml`, `.env.example`, `config/*`), clientes HTTP/SOAP, filas, referencias de banco de dados, servidores ou pastas compartilhadas.

### 3. Gerar Rascunho de `projects/<id>.yaml` e Diff de `dependencies.yaml`
- Preencha `projects/<id>.yaml` conforme `eng://schemas/project`, definindo `last_verified_at` com a data atual (`YYYY-MM-DD`).
- Proponha entradas em `dependencies.yaml` classificando:
  - `kind: hard` para chamadas/arquivos/tabelas comprovados em codigo ou configuracao.
  - `kind: implicit` (com `reason`) apenas quando documentado ou confirmado pelo time.
- Em um bloco separado de notas para o PR, liste a **evidencia (`arquivo:linha`)** de cada campo preenchido e todos os itens marcados com `TODO (confirmar com o time)`.

### 4. Validar Antes de Abrir o Pull Request
Execute a CLI oficial de validacao sobre o diretorio de conhecimento atualizado:
```bash
npm run validate -- <caminho-do-knowledge-repo>
```
*(No Windows PowerShell com restricao de ExecutionPolicy, use `npm.cmd run validate -- <caminho-do-knowledge-repo>`.)*

So entregue o rascunho pronto para PR quando o comando retornar exit code `0`.

