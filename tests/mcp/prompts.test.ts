import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { createConnectedTestClient } from "./helpers.js";

describe("MCP Contract: Prompts", () => {
  it("lists exactly the 4 SDLC prompts", async () => {
    const { client, close } = await createConnectedTestClient();
    try {
      const { prompts } = await client.listPrompts();
      const names = prompts.map((p) => p.name).sort();
      assert.deepEqual(names, [
        "draft-incident-record",
        "onboard-project",
        "pre-mep-impact-check",
        "triage-incident",
      ]);
    } finally {
      await close();
    }
  });

  it("renders onboard-project for dev, functional-analyst, and architect", async () => {
    const { client, close } = await createConnectedTestClient();
    try {
      for (const audience of ["dev", "functional-analyst", "architect"]) {
        const res = await client.getPrompt({
          name: "onboard-project",
          arguments: {
            projectId: "batch-fechamento-01",
            audience,
          },
        });
        assert.equal(res.messages.length, 1);
        const content = res.messages[0].content;
        assert.equal(content.type, "text");
        assert.ok(content.text.includes("batch-fechamento-01"));
        assert.ok(content.text.includes(audience));
        assert.ok(content.text.includes("Mermaid"));
      }
    } finally {
      await close();
    }
  });

  it("renders triage-incident, pre-mep-impact-check, and draft-incident-record", async () => {
    const { client, close } = await createConnectedTestClient();
    try {
      const triage = await client.getPrompt({
        name: "triage-incident",
        arguments: {
          systemId: "batch-fechamento-01",
          symptom: "exit code 137",
        },
      });
      assert.equal(triage.messages[0].content.type, "text");
      assert.ok(
        triage.messages[0].content.text.includes("search_known_incidents"),
      );
      assert.ok(triage.messages[0].content.text.includes("exit code 137"));

      const preMep = await client.getPrompt({
        name: "pre-mep-impact-check",
        arguments: { projectId: "batch-fechamento-01" },
      });
      assert.equal(preMep.messages[0].content.type, "text");
      assert.ok(preMep.messages[0].content.text.includes("analyze_impact"));

      const draft = await client.getPrompt({
        name: "draft-incident-record",
        arguments: {
          systemId: "batch-fechamento-01",
          summary: "Lock during monthly closing",
        },
      });
      assert.equal(draft.messages[0].content.type, "text");
      assert.ok(draft.messages[0].content.text.includes("eng://schemas/incident"));
      assert.ok(
        draft.messages[0].content.text.includes("Lock during monthly closing"),
      );
    } finally {
      await close();
    }
  });

  it("rejects unknown projectId/systemId and invalid audience across prompts", async () => {
    const { client, close } = await createConnectedTestClient();
    try {
      await assert.rejects(
        () =>
          client.getPrompt({
            name: "onboard-project",
            arguments: { projectId: "unknown-id", audience: "dev" },
          }),
        /Project not found/,
      );
      await assert.rejects(() =>
        client.getPrompt({
          name: "onboard-project",
          arguments: {
            projectId: "batch-fechamento-01",
            audience: "invalid-role",
          },
        }),
      );
      await assert.rejects(
        () =>
          client.getPrompt({
            name: "triage-incident",
            arguments: { systemId: "unknown-id", symptom: "500" },
          }),
        /Project not found/,
      );
      await assert.rejects(
        () =>
          client.getPrompt({
            name: "pre-mep-impact-check",
            arguments: { projectId: "unknown-id" },
          }),
        /Project not found/,
      );
      await assert.rejects(
        () =>
          client.getPrompt({
            name: "draft-incident-record",
            arguments: { systemId: "unknown-id", summary: "Crash" },
          }),
        /Project not found/,
      );
    } finally {
      await close();
    }
  });
});
