import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { flagValue, parseFlags, writeJson } from "./core.ts";
import { AgentCostStore, type Pricing, type UsageRecord } from "./index.ts";

async function jsonFile<T>(path: string): Promise<T> {
  return JSON.parse(await readFile(path, "utf8")) as T;
}
function dbPath(flags: Map<string, string | true>): string {
  return flagValue(flags, "db") ?? join(homedir(), ".agentcost", "usage.sqlite");
}

export async function main(args = process.argv.slice(2)): Promise<void> {
  const { positional, flags } = parseFlags(args);
  const command = positional[0];
  if (!command || command === "help" || flags.has("help")) {
    process.stdout.write("Usage: agentcost <add|import|export|report> [file] --pricing pricing.json [--db path] [--json] [--budget USD]\n");
    return;
  }
  const pricingPath = flagValue(flags, "pricing");
  if (!pricingPath && (command === "add" || command === "import")) throw new Error("--pricing pricing.json is required for add/import");
  const pricing = pricingPath ? await jsonFile<Pricing>(pricingPath) : { models: {} };
  const path = dbPath(flags);
  // Reading must not create an empty database: a wrong --db would report zero spend.
  if ((command === "report" || command === "export") && path !== ":memory:" && !existsSync(path)) {
    throw new Error(`No usage database at ${path}. Run add or import first, or check --db.`);
  }
  const store = new AgentCostStore(path, pricing);
  try {
    let output: unknown;
    if (command === "add") {
      const input = flagValue(flags, "input") ?? positional[1];
      if (!input) throw new Error("add requires a usage JSON file or --input");
      output = store.add(await jsonFile<UsageRecord>(input));
    } else if (command === "import") {
      if (!positional[1]) throw new Error("import requires a usage JSON file");
      const data = await jsonFile<UsageRecord[] | { records: UsageRecord[] }>(positional[1]);
      output = store.import(Array.isArray(data) ? data : data.records);
    } else if (command === "export") {
      output = store.export();
    } else if (command === "report") {
      const group = flagValue(flags, "by") ?? "team";
      if (!["team", "project", "workflow", "provider"].includes(group)) throw new Error("--by must be team, project, workflow, or provider");
      const report = store.report(group as "team" | "project" | "workflow" | "provider");
      const budgetText = flagValue(flags, "budget");
      const budget = budgetText === undefined ? undefined : Number(budgetText);
      if (flags.has("budget") && (budget === undefined || !Number.isFinite(budget) || budget < 0)) {
        throw new Error("--budget must be a non-negative USD amount");
      }
      output = { ...report, budgetAlert: budget !== undefined && report.totalUsd > budget + 1e-9 };
      if ((output as { budgetAlert: boolean }).budgetAlert) process.exitCode = 1;
    } else {
      throw new Error(`Unknown command: ${command}`);
    }
    if (flags.has("json") || command === "export") writeJson(output);
    else process.stdout.write(`${JSON.stringify(output, null, 2)}\n`);
  } finally {
    store.close();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 2;
  });
}
