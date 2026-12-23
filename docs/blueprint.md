# Blueprint de Arquitetura — `eng-context-mcp`

> **Description sugerida (GitHub):**  
> `Read-only GitOps MCP server for shared engineering knowledge: service catalog, dependency impact graphs, known incidents, and SDLC skills.`

---

## 1. Visão Geral & Problema

Em equipes de TI que mantêm **sistemas legados, batches (ex.: Control-M), APIs, evoluções e incidentes**, o conhecimento estrutural costuma ficar fragmentado ou preso na cabeça de poucos especialistas. Quando cada profissional usa assistentes de IA (GitHub Copilot, Antigravity, Claude) isoladamente, o agente trabalha "ilhado" — repetindo investigações, ignorando impactos em cascata e desconhecendo incidentes já resolvidos.

O **`eng-context-mcp`** resolve isso como um servidor **Model Context Protocol (MCP)** leve, determinístico e **100% *read-only***, alimentado por um repositório Git de conhecimento (*GitOps / Docs-as-Code*).

### Objetivos Duplos
1. **Estudo & Portfólio Público:** dominar na prática as primitivas do MCP (`Resources`, `Tools`, `Prompts`, *Resource Templates* e testes de contrato via `InMemoryTransport`), com dataset fictício realista e dataset pessoal — **zero dado corporativo ou sensível**.
2. **POC Corporativa Viável:** arquitetura pronta para ser apresentada e validada em grandes organizações (ex.: bancos), servindo não apenas **Desenvolvedores**, mas também **Analistas Funcionais, Arquitetos e Onboarding de novos membros**.

---

## 2. Princípios Arquiteturais & Restrições

| Princípio | Decisão | Motivo |
| :--- | :--- | :--- |
| **Zero Dado Sensível** | Apenas metadados de engenharia (sistemas, dependências, pipelines, incidentes técnicos, skills). | Viável em ambientes bancários sem expor PII/dados de clientes. |
| **Read-Only + GitOps** | O MCP apenas **lê**; toda atualização entra via **Git Pull Request + revisão humana + validação de schema no CI**. | Auditoria completa (`git blame`), zero risco de IA corromper a base. |
| **Desacoplamento Total** | O servidor recebe `--knowledge-dir <path>` apontando para qualquer clone local de conhecimento. | Mesmo motor para projetos pessoais, demo pública e POC corporativa. |
| **Artifactory-Friendly** | Runtime em **TypeScript / Node.js** com o mínimo de dependências (`@modelcontextprotocol/sdk`, `zod`, `yaml`). Zero DB, zero Docker, zero rede externa. | Roda local via `stdio` sem depender de infra, firewall ou dezenas de pacotes externos. |
| **Economia de Tokens** | Máximo de **4 tools enxutas** (~600–900 tokens fixos), computação do grafo feita em código local (0 tokens de LLM), limites por padrão (`limit`, `maxDepth`) e *Progressive Disclosure*. | Reduz drasticamente o consumo de tokens frente à leitura bruta de docs/repos. |
| **Transparência de Validade** | Campo `last_verified_at` gera indicador `fresh` / `stale` (> 90 dias) nas respostas. | Evita que a IA afirme dados obsoletos com falsa confiança. |

---

## 3. Arquitetura de Alto Nível

```mermaid
flowchart LR
    User["Dev / Analista / Arquiteto"] --> Client["Cliente MCP (VS Code Copilot / Antigravity)"]
    Client -- "stdio (JSON-RPC 2.0)" --> Server["eng-context-mcp (Read-Only)"]
    Server --> Core["Core Engine (Loader, Graph, Impact, Search)"]
    Core -- "Leitura local" --> Repo["Knowledge Repo (Git YAML/MD)"]
    Skill["Skill: catalog-repository"] -- "Inspeciona repo + consulta schema" --> Client
    Client -- "Gera diff / YAML" --> PR["Pull Request + CI Validator"]
    PR -- "Merge aprovado" --> Repo
```

### Estrutura Sugerida do Repositório (`eng-context-mcp`)

```text
eng-context-mcp/
├── src/
│   ├── core/
│   │   ├── schemas.ts          # Zod schemas (schema_version: 1)
│   │   ├── loader.ts           # Carrega e valida --knowledge-dir
│   │   ├── graph.ts            # Grafo upstream/downstream + Mermaid + acoplamento implícito
│   │   ├── incidents.ts        # Busca determinística de incidentes conhecidos
│   │   └── skills.ts           # Recomendação de skills por projeto/stack/etapa SDLC
│   ├── mcp/
│   │   ├── server.ts           # Montagem do McpServer (independente de transporte)
│   │   ├── resources.ts        # Resources e Resource Templates
│   │   ├── tools.ts            # As 4 Tools determinísticas
│   │   └── prompts.ts          # Prompts por perfil e rituais SDLC
│   ├── cli/
│   │   └── validate.ts         # CLI `npm run validate` para CI de repos de conhecimento
│   └── index.ts                # Entrypoint stdio (--knowledge-dir)
├── tests/
│   ├── core/                   # Testes unitários (grafo, impacto implícito, frescor, busca)
│   └── mcp/                    # Testes de contrato MCP usando InMemoryTransport
├── examples/
│   ├── demo-enterprise/        # Cenário fictício realista (legados, batches, APIs, Sonar, incidentes)
│   └── personal/               # Template leve para projetos pessoais
├── skills/
│   └── catalog-repository/     # Skill para inspecionar um repo e gerar inputs para o MCP
├── .vscode/
│   └── mcp.json.example        # Exemplo pronto para plugar no VS Code / Copilot
└── docs/
    └── blueprint.md            # Este documento
```

---

## 4. Estrutura & Schemas do Repositório de Conhecimento

```text
knowledge-repo/
├── projects/
│   └── <project-id>.yaml
├── dependencies.yaml
├── incidents/
│   └── <incident-id>.yaml
└── skills/
    └── catalog.yaml
```

### 4.1 Ficha do Projeto (`projects/<project-id>.yaml`)
Projetada para atender **Dev, Analista Funcional e Arquiteto** com campos opcionais e estáveis:

```yaml
schema_version: 1
id: batch-fechamento-01
name: "Batch de Fechamento Diário"
type: batch # legacy | api | batch | frontend | library
domain: "Financeiro"
business_group: "cobranca-pj"
owner: "squad-core-ops"
last_verified_at: "2026-12-23"

business_summary: >
  Consolida lançamentos do dia e gera arquivos de saída para faturamento e relatórios de risco.

tech:
  stack: ["Java 17", "Spring Batch", "Control-M"]
  runtime: "Java 17"
  build_tool: "Maven 3.9"
  repo_url: "https://git.example.internal/core/batch-fechamento-01"

ci_cd:
  provider: "azure-pipelines" # azure-pipelines | github-actions | jenkins | none
  pipeline_url: "https://dev.azure.example/core/_build?definitionId=42"
  quality:
    sonarqube_enabled: true
    sonarqube_url: "https://sonar.example.internal/dashboard?id=batch-fechamento-01"

shared_resources:
  servers: ["srv-batch-prod-02"]
  databases: ["db-legacy-core"]
  folders: ["/mnt/exports/daily"]

critical_notes:
  - "Janela crítica entre 02h00 e 04h00; reprocessamento exige limpeza da pasta staging."
```

### 4.2 Grafo de Dependências (`dependencies.yaml`) — Explícitas e Invisíveis

```yaml
schema_version: 1
dependencies:
  # Dependência técnica direta (código/config)
  - from: api-pagamentos
    to: batch-fechamento-01
    relation: generates_file # calls_api | generates_file | triggers | updates_table | must_run_before | co_changed_with
    kind: hard

  # Dependência invisível / conhecimento tribal
  - from: batch-fechamento-01
    to: batch-relatorio-risco
    relation: must_run_before
    kind: implicit
    reason: "A pasta /mnt/exports/daily precisa estar atualizada antes das 04h."

  - from: legado-contratos
    to: api-faturamento
    relation: co_changed_with
    kind: implicit
    reason: "Regra de cálculo replicada nos dois; quase toda alteração em um exige ajuste no outro."
```

> **Acoplamento implícito automático:** o motor do grafo cruza automaticamente projetos que declaram os mesmos `shared_resources` (`servers`, `databases`, `folders`) ou o mesmo `business_group` / `owner`, revelando vizinhos ocultos sem exigir cadastro manual par-a-par.

### 4.3 Incidentes Conhecidos (`incidents/<incident-id>.yaml`)

```yaml
schema_version: 1
id: inc-2026-014
title: "Timeout no batch-fechamento-01 após alto volume mensal"
systems: ["batch-fechamento-01", "legado-extrato"]
symptoms:
  - "Control-M exit code 137"
  - "Lock na tabela TBL_MOVIMENTOS"
root_cause: "Concorrência com job de limpeza executando na mesma janela do db-legacy-core."
resolution: "Reexecutar a partir do step 3 após confirmar liberação do lock."
prevention: "Validar janela do Control-M antes de qualquer MEP que altere horário de batch."
recorded_at: "2026-11-10"
```

### 4.4 Catálogo de Skills (`skills/catalog.yaml`)

```yaml
schema_version: 1
skills:
  - id: pre-mep-batch-check
    title: "Checklist Pré-MEP para Batches Control-M"
    sdlc_stages: ["mep", "post-mep"]
    project_types: ["batch", "legacy"]
    stacks: ["Control-M"]
    summary: "Valida janelas, pastas compartilhadas, plano de rollback e impacto downstream."
    reference: "docs/skills/pre-mep-batch-check.md"
```

---

## 5. Contrato MCP (Superfície Enxuta)

### 5.1 `Resources` (Leitura direta + Templates)
- `eng://catalog/projects` — Lista resumida de todos os projetos/sistemas (com `freshness`).
- `eng://projects/{id}` *(Resource Template)* — Ficha completa de um projeto específico.
- `eng://dependencies/graph` — Grafo completo (nós + arestas `hard`/`implicit`).
- `eng://skills/catalog` — Catálogo completo de skills recomendáveis.
- `eng://schemas/{type}` *(Resource Template: `project | dependencies | incident | skill`)* — Contrato/template oficial consumido pela skill `catalog-repository`.

### 5.2 `Tools` (4 Ferramentas Determinísticas)
1. **`analyze_impact`** (`targetId`, `maxDepth = 3`, `includeMermaid = true`)
   - Percorre o grafo *upstream* e *downstream* em código TypeScript (0 tokens de LLM).
   - Separa claramente: **impactos técnicos (`hard`)**, **alertas de dependências invisíveis (`implicit` + `reason`)** e **vizinhos por recurso compartilhado** (`servers`, `databases`, `folders`, `business_group`).
   - Opcionalmente retorna o diagrama **Mermaid** pronto e exato.
2. **`search_known_incidents`** (`query`, `systemId?`, `limit = 5`)
   - Busca por sintoma, erro ou sistema e retorna resumo enxuto (`id`, `title`, `root_cause`, `resolution`).
3. **`recommend_skills`** (`projectId?`, `stage?`, `stack?`, `limit = 5`)
   - Cruza projeto + etapa do SDLC (`refinement`, `dev`, `incident`, `mep`, `post-mep`) e sugere skills/checklists aplicáveis.
4. **`get_project_context`** (`projectId`)
   - Pacote único e enxuto: ficha do projeto + indicador `freshness` + dependências diretas (`hop = 1`) + incidentes recentes + skills recomendadas.

### 5.3 `Prompts` (Rituais de Equipe & Onboarding)
1. **`onboard-project`** (`projectId`, `audience: "dev" | "functional-analyst" | "architect"`) — Gera documentação sob medida + diagrama Mermaid para novos membros ou outros papéis.
2. **`triage-incident`** (`systemId`, `symptom`) — Guia investigação cruzando `search_known_incidents` + `analyze_impact` (upstream).
3. **`pre-mep-impact-check`** (`projectId`) — Checklist pré-MEP cruzando dependências (`hard` + `implicit`), recursos compartilhados e incidentes históricos.
4. **`draft-incident-record`** (`systemId`, `summary`) — Gera o YAML padronizado de um incidente recém-resolvido pronto para PR.

---

## 6. Skill Complementar: `catalog-repository`

Objetivo: **eliminar a fricção de cadastro e manutenção** de repositórios vivos.

### Fluxo da Skill
1. Lê `eng://schemas/project` e `eng://catalog/projects` no MCP (evita duplicar IDs ou errar formato).
2. Inspeciona o repositório alvo buscando evidências reais:
   - `README.md`, `package.json`, `pom.xml`, `.nvmrc`, `Dockerfile` → stack, runtime, build.
   - `.github/workflows/*`, `azure-pipelines.yml`, `Jenkinsfile`, `sonar-project.properties` → CI/CD e SonarQube.
   - Configs, clientes HTTP/SOAP, filas, referências de DB/pastas → dependências candidatas.
3. Gera `projects/<id>.yaml` e diff de `dependencies.yaml`, **anexando evidência (arquivo/linha)** para cada item detectado.
4. Marca explicitamente `TODO (confirmar com o time)` em campos humanos/implícitos (`owner`, `business_group`, dependências invisíveis de Control-M) — **nunca inventa**.
5. Roda `npm run validate` antes de entregar o rascunho pronto para PR.

---

## 7. Roadmap em Fases

### Fase 1 — MVP (Estudo, Portfólio & POC Local)
- [ ] Setup TypeScript + `@modelcontextprotocol/sdk` + `zod` + `yaml` + Vitest/Node Test Runner.
- [ ] Core engine (`loader`, `schemas`, `graph` + Mermaid + acoplamento implícito, `incidents`, `skills`, cálculo de `freshness`).
- [ ] CLI `validate` para validar diretórios de conhecimento no CI.
- [ ] Servidor MCP `stdio` com os 5 `Resources`, 4 `Tools` e 4 `Prompts`.
- [ ] Testes de contrato MCP reais via `InMemoryTransport`.
- [ ] Dataset fictício `examples/demo-enterprise/` + `.vscode/mcp.json.example`.
- [ ] Skill `skills/catalog-repository/SKILL.md`.

### Fase 2 — Evolução Opcional (Pós-validação)
- [ ] Transporte `Streamable HTTP` (mesmo `server.ts`, rodando como serviço interno compartilhado).
- [ ] `glossary.yaml` para siglas/termos de negócio em sistemas legados.
- [ ] Check leve de CI para detectar mudanças em arquivos-chave (`package.json`, `pom.xml`, pipelines) e alertar drift de catálogo.
- [ ] Suporte futuro ao padrão descentralizado (`catalog-info.yaml` na raiz de cada repo, estilo Backstage).

---

## 8. Prompt Pronto para Iniciar no Novo Repositório

Ao abrir o novo repositório `eng-context-mcp` em um chat limpo, salve este arquivo em `docs/blueprint.md` e envie:

> Leia `docs/blueprint.md` e vamos iniciar o projeto `eng-context-mcp` seguindo o fluxo SDD (`sdd-init` seguido de `sdd-spec` / `sdd-plan` para a Fase 1 — MVP). Mantenha o escopo enxuto, zero dependências desnecessárias (Artifactory-friendly) e foco em testes de contrato MCP reais.
