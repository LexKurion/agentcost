import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

export interface ModelPrice {
  inputPerMillionUsd: number;
  outputPerMillionUsd: number;
  toolCallUsd?: number;
}
export interface Pricing { models: Record<string, ModelPrice> }
export interface UsageRecord {
  timestamp?: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs?: number;
  workflow?: string;
  team?: string;
  project?: string;
  toolCalls?: number;
}
export interface CostRecord extends Required<Pick<UsageRecord, "provider" | "model" | "inputTokens" | "outputTokens">> {
  timestamp: string;
  latencyMs: number;
  workflow: string;
  team: string;
  project: string;
  toolCalls: number;
  costUsd: number;
}
export interface CostSummary {
  totalUsd: number;
  records: number;
  groups: Array<{ name: string; totalUsd: number; records: number }>;
}

function validateUsage(record: UsageRecord): void {
  if (!record.provider?.trim() || !record.model?.trim()) throw new Error("provider and model are required");
  for (const [key, value] of Object.entries({
    inputTokens: record.inputTokens, outputTokens: record.outputTokens,
    latencyMs: record.latencyMs ?? 0, toolCalls: record.toolCalls ?? 0
  })) {
    if (!Number.isFinite(value) || value < 0) throw new Error(`${key} must be a non-negative number`);
  }
}

export function calculateCost(record: UsageRecord, pricing: Pricing): number {
  validateUsage(record);
  const price = pricing.models[`${record.provider}/${record.model}`];
  if (!price) throw new Error(`No pricing configured for ${record.provider}/${record.model}`);
  for (const key of ["inputPerMillionUsd", "outputPerMillionUsd", "toolCallUsd"] as const) {
    const value = price[key] ?? 0;
    if (!Number.isFinite(value) || value < 0) throw new Error(`Invalid ${key} price for ${record.provider}/${record.model}`);
  }
  return record.inputTokens * price.inputPerMillionUsd / 1_000_000
    + record.outputTokens * price.outputPerMillionUsd / 1_000_000
    + (record.toolCalls ?? 0) * (price.toolCallUsd ?? 0);
}

export class AgentCostStore {
  private readonly db: DatabaseSync;
  private readonly pricing: Pricing;
  constructor(path: string, pricing: Pricing) {
    this.pricing = pricing;
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path, { timeout: 5000 });
    this.db.exec(`CREATE TABLE IF NOT EXISTS usage (
      id INTEGER PRIMARY KEY, timestamp TEXT NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL,
      input_tokens INTEGER NOT NULL, output_tokens INTEGER NOT NULL, latency_ms REAL NOT NULL,
      workflow TEXT NOT NULL, team TEXT NOT NULL, project TEXT NOT NULL, tool_calls INTEGER NOT NULL,
      cost_usd REAL NOT NULL
    ); CREATE INDEX IF NOT EXISTS usage_timestamp_idx ON usage(timestamp);`);
  }

  add(record: UsageRecord): CostRecord {
    const costUsd = calculateCost(record, this.pricing);
    const result: CostRecord = {
      timestamp: record.timestamp ?? new Date().toISOString(),
      provider: record.provider, model: record.model, inputTokens: record.inputTokens,
      outputTokens: record.outputTokens, latencyMs: record.latencyMs ?? 0,
      workflow: record.workflow ?? "", team: record.team ?? "", project: record.project ?? "",
      toolCalls: record.toolCalls ?? 0, costUsd
    };
    this.db.prepare(`INSERT INTO usage(timestamp,provider,model,input_tokens,output_tokens,latency_ms,workflow,team,project,tool_calls,cost_usd)
      VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(
      result.timestamp, result.provider, result.model, result.inputTokens, result.outputTokens,
      result.latencyMs, result.workflow, result.team, result.project, result.toolCalls, result.costUsd
    );
    return result;
  }

  import(records: UsageRecord[]): CostRecord[] {
    this.db.exec("BEGIN");
    try {
      const inserted = records.map(record => this.add(record));
      this.db.exec("COMMIT");
      return inserted;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  export(): CostRecord[] {
    const rows = this.db.prepare(`SELECT timestamp,provider,model,input_tokens AS inputTokens,
      output_tokens AS outputTokens,latency_ms AS latencyMs,workflow,team,project,tool_calls AS toolCalls,cost_usd AS costUsd
      FROM usage ORDER BY timestamp,id`).all() as unknown as CostRecord[];
    return rows;
  }

  report(groupBy: "team" | "project" | "workflow" | "provider" = "team"): CostSummary {
    const rows = this.db.prepare(`SELECT ${groupBy} AS name, SUM(cost_usd) AS totalUsd, COUNT(*) AS records
      FROM usage GROUP BY ${groupBy} ORDER BY totalUsd DESC`).all() as unknown as Array<{ name: string; totalUsd: number; records: number }>;
    const total = this.db.prepare("SELECT COALESCE(SUM(cost_usd),0) AS totalUsd, COUNT(*) AS records FROM usage")
      .get() as { totalUsd: number; records: number };
    return { totalUsd: total.totalUsd, records: total.records, groups: rows };
  }

  close(): void { this.db.close(); }
}
