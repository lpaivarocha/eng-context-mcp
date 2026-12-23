import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { searchKnownIncidents } from "../../src/core/incidents.js";
import type { KnowledgeBase } from "../../src/core/loader.js";
import type { Incident } from "../../src/core/schemas.js";

function makeKb(incidents: Incident[]): KnowledgeBase {
  return {
    rootDir: "/virtual",
    projects: [],
    projectsById: new Map(),
    dependencies: [],
    incidents,
    skills: [],
  };
}

describe("searchKnownIncidents", () => {
  const sampleIncidents: Incident[] = [
    {
      schema_version: 1,
      id: "inc-2026-014",
      title: "Timeout no batch-fechamento-01 apos alto volume mensal",
      systems: ["batch-fechamento-01", "legado-contratos"],
      symptoms: ["Control-M exit code 137", "Lock na tabela TBL_MOVIMENTOS"],
      root_cause: "Concorrencia com job de limpeza no db-legacy-core.",
      resolution: "Reexecutar a partir do step 3 apos liberacao do lock.",
      prevention: "Validar janela do Control-M antes de MEP.",
      recorded_at: "2026-11-10",
    },
    {
      schema_version: 1,
      id: "inc-2026-021",
      title: "Divergencia de calculo entre legado-contratos e api-faturamento",
      systems: ["legado-contratos", "api-faturamento"],
      symptoms: ["HTTP 422", "Valor divergente na fatura"],
      root_cause: "Alteracao feita apenas na API sem replicar no legado.",
      resolution: "Aplicar hotfix no modulo de calculo do legado.",
      recorded_at: "2026-12-01",
    },
  ];

  it("matches by symptom text and respects limit", () => {
    const kb = makeKb(sampleIncidents);
    const res = searchKnownIncidents(kb, {
      query: "exit code 137",
      limit: 1,
    });
    assert.equal(res.total_matches, 1);
    assert.equal(res.results.length, 1);
    assert.equal(res.results[0].id, "inc-2026-014");
  });

  it("filters by systemId", () => {
    const kb = makeKb(sampleIncidents);
    const res = searchKnownIncidents(kb, {
      query: "legado",
      systemId: "api-faturamento",
    });
    assert.equal(res.total_matches, 1);
    assert.equal(res.results[0].id, "inc-2026-021");
  });

  it("returns empty list when nothing matches", () => {
    const kb = makeKb(sampleIncidents);
    const res = searchKnownIncidents(kb, { query: "nonexistent-error-xyz" });
    assert.equal(res.total_matches, 0);
    assert.deepEqual(res.results, []);
  });
});

