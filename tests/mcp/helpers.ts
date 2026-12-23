import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { KnowledgeBase } from "../../src/core/loader.js";
import type {
  DependencyEdge,
  Incident,
  Project,
  SkillEntry,
} from "../../src/core/schemas.js";
import { createMcpServer } from "../../src/mcp/server.js";

export const FIXED_NOW = new Date("2026-12-23T00:00:00Z");

export function createFixtureKnowledgeBase(): KnowledgeBase {
  const projects: Project[] = [
    {
      schema_version: 1,
      id: "api-pagamentos",
      name: "API de Pagamentos",
      type: "api",
      domain: "Financeiro",
      business_group: "cobranca-pj",
      owner: "squad-pagamentos",
      last_verified_at: "2026-12-10",
      business_summary: "Processa pagamentos e gera arquivos de liquidacao.",
      tech: {
        stack: ["Node.js", "TypeScript"],
        runtime: "Node 22",
        build_tool: "npm",
      },
      shared_resources: {
        servers: [],
        databases: ["db-legacy-core"],
        folders: [],
      },
      critical_notes: ["SLA 99.9% em horario comercial."],
    },
    {
      schema_version: 1,
      id: "batch-fechamento-01",
      name: "Batch de Fechamento Diario",
      type: "batch",
      domain: "Financeiro",
      business_group: "cobranca-pj",
      owner: "squad-core-ops",
      last_verified_at: "2026-08-01",
      business_summary: "Consolida lancamentos do dia e exporta arquivos.",
      tech: {
        stack: ["Java 17", "Spring Batch", "Control-M"],
        runtime: "Java 17",
        build_tool: "Maven 3.9",
      },
      shared_resources: {
        servers: ["srv-batch-prod-02"],
        databases: ["db-legacy-core"],
        folders: ["/mnt/exports/daily"],
      },
      critical_notes: ["Janela critica entre 02h00 e 04h00."],
    },
    {
      schema_version: 1,
      id: "batch-relatorio-risco",
      name: "Batch Relatorio de Risco",
      type: "batch",
      domain: "Risco",
      owner: "squad-risco",
      business_summary: "Gera consolidado regulatorio de risco diario.",
      tech: {
        stack: ["Java 17", "Control-M"],
      },
      shared_resources: {
        servers: [],
        databases: [],
        folders: ["/mnt/exports/daily"],
      },
      critical_notes: [],
    },
  ];

  const dependencies: DependencyEdge[] = [
    {
      from: "api-pagamentos",
      to: "batch-fechamento-01",
      relation: "generates_file",
      kind: "hard",
    },
    {
      from: "batch-fechamento-01",
      to: "batch-relatorio-risco",
      relation: "must_run_before",
      kind: "implicit",
      reason: "Pasta /mnt/exports/daily precisa estar atualizada antes das 04h.",
    },
  ];

  const incidents: Incident[] = [
    {
      schema_version: 1,
      id: "inc-2026-014",
      title: "Timeout no batch-fechamento-01 apos alto volume mensal",
      systems: ["batch-fechamento-01"],
      symptoms: ["Control-M exit code 137", "Lock na tabela TBL_MOVIMENTOS"],
      root_cause: "Concorrencia com job de limpeza no db-legacy-core.",
      resolution: "Reexecutar a partir do step 3 apos liberacao do lock.",
      prevention: "Validar janela do Control-M antes de MEP.",
      recorded_at: "2026-11-10",
    },
  ];

  const skills: SkillEntry[] = [
    {
      id: "pre-mep-batch-check",
      title: "Checklist Pre-MEP para Batches Control-M",
      sdlc_stages: ["mep", "post-mep"],
      project_types: ["batch", "legacy"],
      stacks: ["Control-M"],
      summary: "Valida janelas, pastas compartilhadas e plano de rollback.",
      reference: "docs/skills/pre-mep-batch-check.md",
    },
  ];

  return {
    rootDir: "/virtual-fixture",
    projects,
    projectsById: new Map(projects.map((p) => [p.id, p])),
    dependencies,
    incidents,
    skills,
  };
}

export async function createConnectedTestClient(
  kb: KnowledgeBase = createFixtureKnowledgeBase(),
): Promise<{ client: Client; close: () => Promise<void> }> {
  const server = createMcpServer(kb, { now: () => FIXED_NOW });
  const client = new Client({
    name: "eng-context-mcp-test-client",
    version: "1.0.0",
  });

  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();

  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport),
  ]);

  return {
    client,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}

