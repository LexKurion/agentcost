# AgentCost

A local SQLite ledger for LLM usage and agent tool calls. Pricing is supplied by your organization; no vendor prices are assumed. Usage rows capture provider, model, token counts, latency, workflow, team, project, and tool calls.

## Install

```sh
npm install
npm run build
```

Run directly after building with `node bin/agentcost.ts`. The default database is `~/.agentcost/usage.sqlite`; override it with `--db`.

## Usage

Create `pricing.json` with model rates per one million tokens:

```json
{ "models": { "acme/model-x": { "inputPerMillionUsd": 2, "outputPerMillionUsd": 8, "toolCallUsd": 0.002 } } }
```

Add a usage record, import/export batches, and report chargeback. Runnable pricing and usage samples are in `fixtures/`:

```sh
agentcost add fixtures/usage.example.json --pricing fixtures/pricing.example.json --db usage.sqlite
agentcost report --by team --budget 1 --db usage.sqlite --json
agentcost export --db usage.sqlite
```

`add` and `import` require `--pricing`; reports and exports read already-calculated costs and do not. Import accepts an array or `{ "records": [...] }`. Reports group by `team`, `project`, `workflow`, or `provider`. A budget overrun returns exit code `1`. JSON import/export is portable; prices are recalculated on import from the selected rate file.

## Configuration

Pricing keys use `provider/model`; each model has `inputPerMillionUsd`, `outputPerMillionUsd`, and optional `toolCallUsd`. All prices and usage values must be finite and non-negative.

## Roadmap

- Rolling-period budgets and alert webhooks
- Provider adapters and live pricing feeds
- Interactive dashboards and CSV exports
