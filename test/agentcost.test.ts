import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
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

const bin = fileURLToPath(new URL("../bin/agentcost.ts", import.meta.url));
const cli = (...args: string[]) => spawnSync(process.execPath, [bin, ...args], { encoding: "utf8" });

test("report and export fail on a missing database instead of creating it", () => {
  const dir = mkdtempSync(join(tmpdir(), "agentcost-test-"));
  const db = join(dir, "typo", "usage.sqlite");
  try {
    for (const command of [["report", "--budget", "1"], ["export"]]) {
      const run = cli(...command, "--db", db);
      assert.equal(run.status, 2, command[0]);
      assert.match(run.stderr, /No usage database at/);
    }
    assert.equal(existsSync(db), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("spend exactly at the budget is not an alert", () => {
  const dir = mkdtempSync(join(tmpdir(), "agentcost-test-"));
  const file = (name: string, value: unknown) => {
    writeFileSync(join(dir, name), JSON.stringify(value));
    return join(dir, name);
  };
  const record = { provider: "example", model: "tool", inputTokens: 0, outputTokens: 0, toolCalls: 1 };
  const prices = file("pricing.json", { models: { "example/tool": { inputPerMillionUsd: 0, outputPerMillionUsd: 0, toolCallUsd: 0.1 } } });
  const db = join(dir, "usage.sqlite");
  try {
    assert.equal(cli("import", file("usage.json", [record, record, record]), "--pricing", prices, "--db", db).status, 0);
    assert.equal(cli("report", "--db", db, "--budget", "0.3").status, 0);
    assert.equal(cli("report", "--db", db, "--budget", "0.29").status, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// Another process holds the write lock for a moment, as a second CLI run would.
async function lockedFor(path: string, ms: number) {
  const code = `const { DatabaseSync } = require("node:sqlite");
    const db = new DatabaseSync(${JSON.stringify(path)});
    db.exec("BEGIN EXCLUSIVE");
    process.stdout.write("locked");
    setTimeout(() => db.exec("COMMIT"), ${ms});`;
  const holder = spawn(process.execPath, ["-e", code], { stdio: ["ignore", "pipe", "inherit"] });
  const done = once(holder, "exit");
  await once(holder.stdout, "data");
  return { done };
}

test("waits for another writer instead of failing", async () => {
  const dir = mkdtempSync(join(tmpdir(), "agentcost-test-"));
  const path = join(dir, "usage.sqlite");
  const store = new AgentCostStore(path, pricing);
  try {
    const lock = await lockedFor(path, 500);
    store.add(usage);
    assert.equal(store.export().length, 1);
    await lock.done;
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
