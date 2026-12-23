# Project Overview

- **Project Name:** `eng-context-mcp`
- **Last Updated:** `2026-12-23`

## Vision & Objective
Fornecer um servidor **Model Context Protocol (MCP)** leve, determinístico e **100% *read-only*** alimentado por um repositório Git de conhecimento (*GitOps / Docs-as-Code*). O projeto resolve a fragmentação de conhecimento estrutural em equipes de TI (sistemas legados, batches, APIs, dependências invisíveis, incidentes conhecidos e skills de SDLC), servindo simultaneamente como portfólio público de domínio do protocolo MCP e POC viável para ambientes corporativos restritos.

## Target Users / Personas
- **Desenvolvedor (Dev):** precisa entender rapidamente contexto de um sistema, impactos de mudança, incidentes históricos e checklists de SDLC sem gastar tokens varrendo múltiplos repositórios.
- **Analista Funcional:** precisa consultar visão de negócio, domínio, responsáveis e relações entre sistemas.
- **Arquiteto:** precisa visualizar grafos de dependências explícitas e implícitas (recursos compartilhados, acoplamentos ocultos) e gerar diagramas Mermaid fiéis.
- **Novo Membro (Onboarding):** precisa de documentação guiada e atualizada (com indicador de frescor `fresh`/`stale`) ao entrar em um sistema.

## Core Capabilities (In Scope)
- Leitura e validação estrita (Zod) de diretórios de conhecimento GitOps via `--knowledge-dir <path>`.
- Motor local determinístico de grafo de dependências (`hard` e `implicit`), detecção de acoplamento por recursos compartilhados e geração de diagrama Mermaid.
- Busca determinística de incidentes conhecidos e recomendação de skills por projeto/stack/etapa SDLC.
- Indicador de frescor (`fresh` / `stale` > 90 dias) baseado em `last_verified_at`.
- Superfície MCP enxuta via `stdio`: 5 `Resources` (incluindo templates), 4 `Tools` e 4 `Prompts`.
- CLI `validate` para validação de repositórios de conhecimento em CI.
- Dataset fictício realista (`examples/demo-enterprise/`) e skill complementar (`skills/catalog-repository/`).

## Explicit Non-Goals (Out of Scope)
- Escrita ou mutação automática no repositório de conhecimento pelo servidor MCP (toda alteração entra via Git PR).
- Persistência em banco de dados, Docker obrigatório ou chamadas de rede externa no runtime.
- Armazenamento de dados sensíveis, PII, segredos ou informações corporativas reais.
- Transporte `Streamable HTTP`, glossário (`glossary.yaml`) e suporte descentralizado (`catalog-info.yaml`) — reservados para a Fase 2.

## Key Constraints
- **Artifactory-Friendly:** mínimo absoluto de dependências externas (`@modelcontextprotocol/sdk`, `zod`, `yaml`).
- **Economia de Tokens:** no máximo 4 tools enxutas, limites padrão (`limit`, `maxDepth`) e computação de grafo 100% local.
- **Segurança:** 100% *read-only* em runtime e zero dado sensível no repositório.
