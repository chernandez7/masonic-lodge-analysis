# AGENTS.md

Guidance for coding agents working in this repository.

## Mission

This project analyzes Masonic lodge meeting schedules to find lower-conflict meeting day options, with distance-weighted scoring and HTML/CSV outputs.

Primary workflows:

- Parse lodge data
- Run single-lodge analysis
- Run statewide batch analysis
- Validate parsing/data quality with tests and checks

## Repo At A Glance

Core scripts:

- `parseLodges.ts`: Parse and export lodge data artifacts
- `analyzeMeetings.ts`: Main analysis engine (single lodge + all-lodges batch)
- `checkMissing.ts`: Data quality and parseability diagnostics

Tests:

- `parseLodges.test.ts`
- `parseLodges.integration.test.ts`
- `parseLodges.main.test.ts`
- `checkMissing.test.ts`

Key runtime outputs (generated):

- `meeting-analysis-summary.csv`
- `meeting-analysis-detailed.csv`
- `meeting-analysis-report.html`
- `all-lodges-analysis.csv`

## Environment

Requirements:

- Node.js >= 22.16.0 (see package metadata)
- npm

Install:

```bash
npm install
```

## Canonical Commands

Use these scripts from `package.json` (source of truth):

```bash
npm run parse
npm run analyze -- --lodge "Grand Haven Lodge 139"
npm run analyze -- --all-lodges
npm run check:missing
npm run type-check
npm test
```

Important: `README.md` is current for `npm run analyze`, but `ANALYSIS_README.md` still references `analyze:meetings` in examples. Prefer `npm run analyze` unless/until docs are aligned.

## Common Agent Tasks

### 1) Analyze One Lodge (statewide scope)

```bash
npm run analyze -- --lodge "<Lodge Name>"
```

Notes:

- Default radius is effectively statewide.
- Default analysis excludes weekends.
- HTML report is generated unless `--no-html` is used.

Optional flags:

```bash
--radius <miles>
--no-csv
--no-console
--no-html
--no-viz
--no-weekends
```

### 2) Analyze All Lodges

```bash
npm run analyze -- --all-lodges
```

Output:

- `all-lodges-analysis.csv`

### 3) Check Missing/Unparseable Meeting Data

```bash
npm run check:missing
```

Use this after parser changes or data refreshes.

### 4) Parser/Test Changes

Minimum verification before handing off:

```bash
npm run type-check
npm test
```

## CLI Contract (from analyzeMeetings.ts)

Supported options:

- `--lodge <name>`
- `--radius <miles>`
- `--all-lodges`
- `--no-csv`
- `--no-console`
- `--no-html`
- `--no-viz`
- `--no-weekends`
- `--help`

Behavior:

- If `--all-lodges` is set, it runs batch mode.
- If single-lodge mode is used without `--lodge`, script exits with an error.

## Guardrails For Agents

- Prefer minimal, targeted edits; avoid broad reformatting.
- Do not commit generated CSV/HTML files unless explicitly requested.
- Keep tests green and type-check clean for code changes.
- Preserve data semantics for conflict detection:
  - same week + same day is a conflict
  - distance weighting influences ranking
  - exception months must remain respected
- When updating docs, keep command examples aligned with `package.json` scripts.

## Fast Triage Playbook

If a user says analysis output looks wrong:

1. Confirm target lodge name exists (search in `lodges-final.json`).
2. Re-run with console output enabled.
3. Compare top options and nearest conflict values.
4. Run `npm run check:missing` to detect parse/data quality anomalies.
5. Run tests and type-check if code was changed.

If a user asks to open the report:

1. Run analysis with HTML enabled.
2. Open `meeting-analysis-report.html` in browser.

## Suggested Improvements (Backlog)

- Align `ANALYSIS_README.md` command examples with `package.json`.
- Add a short troubleshooting section for common CLI mistakes (bad lodge name, stale outputs).
- Consider a dedicated `npm run analyze:help` script alias for discoverability.
