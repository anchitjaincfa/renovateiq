# RenovateIQ Architecture

## Decision and stack

RenovateIQ is a zero-secret, privacy-first Next.js App Router application. Review and quote files are processed entirely in the browser. The stack is TypeScript, React, Tailwind CSS, Papa Parse, Zod, Recharts, Vitest, Playwright, GitHub Actions on Node 22, and Vercel Git deployments.

Browser UI -> CSV parser/validator -> deterministic classifier -> scoring engine -> budget allocator -> dashboard/export. Domain functions are pure and accept typed arrays. No analysis request crosses a network boundary.

## Modules

- app/: layout, dashboard, methodology, and print view.
- components/: shell, metrics, ranking board, evidence drawer, import wizard, chart, and budget controls.
- lib/domain/: canonical types.
- lib/analysis/: taxonomy, classification, scoring, and allocation.
- lib/import/: parsers and row validation.
- lib/storage/: versioned browser workspace.
- lib/sample/: committed synthetic fixtures and exact golden output.
- tests/: unit, golden, and browser flows.

The scoring engine precedes the final dashboard. The dashboard always consumes engine output; no result is hard-coded separately.

## Security and privacy

No guest data leaves the browser. Imported text is rendered as text, file limits are enforced, guest names are not required, and browser persistence is disclosed and resettable. A Playwright network test asserts there are no POST requests or cross-origin requests during import/analysis. CI includes a tripwire that fails if App Router API route files or server actions appear without an explicit architecture review.

## Remote-only delivery

Each milestone uses a remote GitHub branch and pull request. No project checkout, dependency install, test, or build runs on the user's computer. GitHub Actions performs:

1. npm ci
2. lint and typecheck
3. Vitest unit and byte-for-byte golden fixture tests
4. next build
5. Playwright browser install
6. production server smoke tests at desktop and 375px, keyboard flow, export/print, network assertions, and console-error assertions

Vercel deploys Git commits. Claude reviews every remote diff before merge. Private-repository branch protection is unavailable on the current plan, so these gates are enforced procedurally and recorded in docs/review-log.md.

## Milestones

1. Product and architecture specification.
2. Deterministic taxonomy, scoring engine, committed fixtures, golden tests, and the initial .github/workflows quality gate.
3. Application shell and engine-backed dashboard.
4. CSV import validation and analysis workflow.
5. Budget planner, evidence, print, and export.
6. Accessibility, responsive polish, and end-to-end suite.
7. Final Claude audit, Vercel production deployment, and deployed smoke test.
