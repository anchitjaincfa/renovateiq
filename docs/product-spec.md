# RenovateIQ Product Specification

## Thesis

RenovateIQ helps independent hotel owners decide what to renovate first. It turns guest-review CSVs and structured contractor quotes into an explainable capital plan. The MVP prioritizes trust: every recommendation exposes its review evidence, score components, cost assumptions, and confidence.

## Core flow

1. Open the preloaded Harborlight Hotel demo.
2. Review the top recommendation and budget summary.
3. Inspect supporting reviews and score explanation.
4. Import review and quote CSVs or restore sample data.
5. Validate recognized and rejected rows.
6. Adjust the available budget.
7. Export the ranked plan.

## MVP scope

- Deterministic, browser-only review analysis.
- Fixed hotel issue taxonomy with negation handling.
- Capex and operational complaints separated.
- Safety/accessibility terms bypass outlier suppression and require manual review.
- Structured review and quote CSV import.
- Ranked actions: Fix first, Get quote, Plan next, Can wait, Review manually.
- Evidence drawer, budget planner, CSV export, printable report.
- Versioned browser storage; no server persistence.

## Non-goals

Authentication, billing, OTA scraping, PDF/OCR quote parsing, LLM clustering, revenue/ROI predictions, vendor marketplace, multi-property optimization, or legal/engineering advice.

## Data contracts

Review CSV required: review_id, review_date, rating, review_text. Optional: source, room_type, stay_type.

Quote CSV required: quote_id, issue_category, project_name, estimated_cost. Optional: vendor, low_estimate, high_estimate, notes.

## Scoring

Components are normalized from 0 to 100: frequency, severity, rating drag, recency, confidence, and relative cost efficiency.

Guest impact = 40% frequency + 25% severity + 20% rating drag + 15% recency.

Adjusted impact = guest impact * (0.55 + 0.45 * confidence).

With a quote, priority = 75% adjusted impact + 25% cost efficiency. Without a quote, priority = adjusted impact.

Guardrails:

- Count each issue at most once per review.
- Split weight when one review contributes to multiple issues.
- Cap uncorroborated non-safety issues.
- Never suppress safety/accessibility signals.
- Missing quotes yield Get quote, never invented estimates.
- Operational issues are shown separately and never funded.
- Display confidence bands, not false precision.

## Sample property

Harborlight Hotel, Monterey, California. 84 rooms, 412 synthetic reviews, six structured quotes, and a 60,000 dollar working budget.

Expected top items:

1. Showers/hot water: 38 reviews, 18,000 dollars, Fix first.
2. Room HVAC: 27 reviews, 31,000 dollars, Fix first.
3. Wi-Fi reliability: 21 reviews, no quote, Get quote.
4. Hallway noise: 15 reviews, 42,000 dollars, Plan next.
5. Lobby carpet: 6 reviews, 9,000 dollars, Can wait.

## Acceptance criteria

- Valid review CSVs analyze without a reload.
- Partial invalid data imports valid rows and reports rejects.
- Positive-only mentions do not create complaints.
- Duplicate IDs are deduplicated and rankings are deterministic.
- Every ranked issue links to contributing reviews.
- Safety terms always surface for manual review.
- Budget allocation never exceeds budget or funds unquoted work.
- Imported text is escaped.
- Core workflows are keyboard accessible and responsive at 375px.
- Sample, import, evidence, budget, export, and print flows work without console errors.
