import test from "node:test";
import assert from "node:assert/strict";
import { AgentCostStore, calculateCost, type Pricing, type UsageRecord } from "../src/index.ts";

const pricing: Pricing = { models: { "example/model-a": { inputPerMillionUsd: 2, outputPerMillionUsd: 8, toolCallUsd: 0.01 } } };
const usage: UsageRecord = { provider: "example", model: "model-a", inputTokens: 500_000, outputTokens: 250_000, toolCalls: 2, team: "platform" };

test("calculates token and tool-call charges from supplied pricing", () => {
  assert.equal(calculateCost(usage, pricing), 3.02);
  assert.throws(() => calculateCost(usage, { models: {} }), /No pricing configured/);
});

test("imports atomically, exports records, and groups chargeback totals", () => {
  const store = new AgentCostStore(":memory:", pricing);
  try {
    store.import([usage, { ...usage, team: "research", inputTokens: 0, outputTokens: 0, toolCalls: 0 }]);
    assert.equal(store.export().length, 2);
    assert.equal(store.report("team").totalUsd, 3.02);
    assert.equal(store.report("team").groups[0]?.name, "platform");
    assert.throws(() => store.import([usage, { ...usage, model: "missing" }]));
    assert.equal(store.export().length, 2);
  } finally {
    store.close();
  }
});
