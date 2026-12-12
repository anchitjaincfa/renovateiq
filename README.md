# RenovateIQ

RenovateIQ is a privacy-first decision tool for independent hotel owners. It turns guest-review CSVs and structured contractor quotes into an explainable renovation plan: what needs manual attention, what to fix first, what needs a quote, and what can wait.

The application is deterministic. It does not claim AI-generated ROI, scrape booking platforms, parse contractor PDFs, or upload guest reviews to a server.

## Product principles

- Guest and quote data stays in the browser.
- Safety and accessibility signals are pinned for manual review.
- Operational complaints are separated from capital work.
- Every score links to source reviews and component values.
- Missing prices produce "Get quote", never invented estimates.
- Budget recommendations never exceed the selected budget.
- Synthetic Harborlight Hotel data is clearly labeled.

The product and scoring contract is in docs/product-spec.md. Architecture and delivery gates are in docs/architecture.md.

## Stack

- Next.js, React, and TypeScript
- Papa Parse for browser-side CSV parsing
- Semantic HTML and custom CSS for responsive decision-support visuals
- Vitest for deterministic and golden-fixture tests
- Playwright for browser verification
- GitHub Actions for remote-only quality checks
- Vercel Git integration for deployment

No database, API key, authentication provider, or server-side data processing is required.

## Supported imports

Reviews:

```csv
review_id,review_date,rating,rating_scale,review_text,source
R-1042,2026-11-28,2,5,"The shower never got hot.",Google
```

Quotes:

```csv
quote_id,issue_key,project_name,estimated_cost,vendor,quoted_date
Q-201,showers:hot-water,Replace mixing valves,18000,Apex Plumbing,2026-11-15
```

## Quality commands

```bash
npm install
npm run lint
npm run typecheck
npm run test
npm run build
npx playwright install --with-deps chromium
npm run test:e2e
```

The first lockfile will be generated in a remote environment. After it is committed, CI should switch from npm install to npm ci.

## Privacy boundary

Review parsing, classification, scoring, budgeting, persistence, and export happen in the browser. CI rejects App Router route handlers and server actions unless the architecture is explicitly reviewed. Playwright also fails if import or analysis triggers a POST or cross-origin request.

## Remote delivery

This repository is built and tested by GitHub Actions. Vercel builds from reviewed Git commits. The project is not checked out or built on the owner's computer.

Claude review decisions are recorded in docs/review-log.md.

## Disclaimer

RenovateIQ provides prioritization guidance, not financial, construction, safety, accessibility, legal, or engineering advice. Safety signals must be investigated by qualified people.
