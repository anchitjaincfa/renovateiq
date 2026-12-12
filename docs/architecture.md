# RenovateIQ Architecture

## Decision

Use a zero-secret, privacy-first Next.js App Router application. Review and quote files are processed entirely in the browser and never uploaded. This supports a functional MVP without a database, account system, or AI key.

## Stack

- Next.js and React with TypeScript
- Tailwind CSS
- Papa Parse for CSV parsing and Zod for validation
- Recharts for impact-versus-cost visualization
- Vitest for deterministic analysis tests
- Playwright for end-to-end tests
- GitHub Actions on Node 22 for remote installs, tests, and builds
- Vercel Git integration for previews and production

## Boundaries

Browser UI -> CSV parser/validator -> deterministic classifier -> scoring engine -> budget allocator -> dashboard/export.

All domain functions are pure and accept typed arrays. No request crosses a network boundary during analysis.

## Modules

- app/: layouts, dashboard, methodology, print view.
- components/: shell, metrics, ranking board, evidence drawer, import wizard, charts, budget controls.
- lib/domain/: canonical types.
- lib/analysis/: taxonomy, classification, scoring, budget allocation.
- lib/import/: review and quote parsing.
- lib/storage/: versioned localStorage workspace.
- lib/sample/: synthetic fixtures.
- tests/: unit and browser flows.

## Security and privacy

No guest data leaves the browser. Imported text is rendered safely. File size and row limits prevent browser exhaustion. Guest names are not required or displayed. Browser persistence is disclosed and resettable. The app does not represent financial, safety, legal, or engineering outcomes as certainty.

## Delivery gates

Each milestone uses a remote branch and pull request. GitHub Actions runs lint, typecheck, unit tests, and production build. Claude reviews the GitHub diff before merge. Vercel deploys only Git commits; no local checkout or build is used.

1. Product and architecture specifications.
2. Application shell and seeded dashboard.
3. Deterministic classifier, scoring engine, and fixtures.
4. Import validation and analysis workflow.
5. Budget planning, evidence, print, and export.
6. Accessibility, responsive polish, and full test suite.
7. Final Claude audit and Vercel deployment.
