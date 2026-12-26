<p align="center">
  <img src="https://raw.githubusercontent.com/LexKurion/.github/main/assets/icons/agentcost.svg" width="76" height="76" alt="AgentCost icon" />
</p>

<h1 align="center">AgentCost</h1>

<p align="center">Local SQLite cost ledger and chargeback reports for LLM usage and AI agent tool calls.</p>

<p align="center">
  <a href="https://github.com/LexKurion/agentcost/actions/workflows/ci.yml"><img src="https://github.com/LexKurion/agentcost/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://www.npmjs.com/package/@lexkurion/agentcost"><img src="https://img.shields.io/npm/v/@lexkurion/agentcost?style=flat-square&color=0ea5e9" alt="npm" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-10b981?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Node-%3E%3D22.18-1d4ed8?style=flat-square&logo=node.js&logoColor=white" alt="Node >=22.18" />
  <img src="https://img.shields.io/badge/Dependencies-0%20runtime-0f172a?style=flat-square" alt="Zero Dependencies" />
  <a href="https://github.com/sponsors/lexkurion"><img src="https://img.shields.io/badge/Sponsor-LexKurion-ea4aaa?style=flat-square&logo=githubsponsors&logoColor=white" alt="Sponsor LexKurion" /></a>
</p>

---


### Run instantly with `npx`

```bash
npx -y @lexkurion/agentcost --help
```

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

---

## Part of the LexKurion Open-Source Suite

Built by **[LexKurion Technology](https://lexkurion.com)** — zero-dependency, MIT-licensed production infrastructure.

- Browse all 12 tools: **[github.com/LexKurion](https://github.com/LexKurion)** · **[lexkurion.com/open-source.html](https://lexkurion.com/open-source.html)**
- Back ongoing maintenance: **[GitHub Sponsors](https://github.com/sponsors/lexkurion)**
