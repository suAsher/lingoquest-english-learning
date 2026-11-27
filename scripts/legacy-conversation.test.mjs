import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "vite";

test("v0.12 conversation text and branches remain byte-identical for old save replay", async () => {
  const server = await createServer({ configFile: false, logLevel: "silent", server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom" });
  try {
    const content = await server.ssrLoadModule("/src/conversation/content.ts");
    const trace = [];
    for (const scene of ["cafe", "directions", "appointment"])
      for (const variant of ["practice", "baseline", "followup"]) {
        const visit = (node, slots) => {
          const { expressionId, ...turn } = content.getConversationTurn(scene, variant, node, slots);
          trace.push([scene, variant, slots, turn]);
          for (const choice of turn.choices)
            if (choice.next) visit(choice.next, { ...slots, ...choice.updates });
        };
        const initial = content.createConversationContext(scene, variant);
        visit(initial.nodeId, initial.slots);
      }
    assert.equal(createHash("sha256").update(JSON.stringify(trace)).digest("hex"), "e5a34846be4df79f3bc86b2ac5931185d350bb3659b24f73908586ec805e7b82");
  } finally { await server.close(); }
});
