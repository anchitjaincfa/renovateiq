# RenovateIQ Product Specification

## Thesis

RenovateIQ helps independent hotel owners decide what to renovate first. It turns guest-review CSVs and structured contractor quotes into an explainable capital plan. Every recommendation exposes its evidence, score components, cost assumptions, and confidence.

## Core flow

Open the synthetic Harborlight Hotel demo, inspect the top recommendation and its evidence, import review and quote CSVs, validate accepted/rejected rows, adjust the budget, and export or print the ranked plan.

## MVP scope and non-goals

The MVP provides deterministic browser-only analysis, a fixed phrase taxonomy with conservative complaint matching, separate capital and operational lanes, a pinned safety review lane, structured CSV import, an evidence drawer, budget planner, CSV export, print view, and versioned local storage.

It does not provide authentication, billing, OTA scraping, PDF/OCR quote parsing, LLM clustering, ROI predictions, a vendor marketplace, multi-property optimization, or legal/engineering advice.

## Canonical inputs

Review CSV fields:

- Required: review_id, review_date, rating, review_text.
- Optional: rating_scale, source, room_type, stay_type.
- review_date is ISO 8601 YYYY-MM-DD.
- rating_scale is 5 or 10 and defaults to 5. rating is normalized to rating/rating_scale*5. Values outside the declared scale are rejected.
- Duplicate review_id rows use the first valid row and report later rows as duplicates.

Quote CSV fields:

- Required: quote_id, issue_key, project_name, estimated_cost. issue_key must be a canonical category:topic key from the detected analysis or template.
- Optional: vendor, low_estimate, high_estimate, notes, quoted_date.
- Currency is USD. estimated_cost accepts a number or a dollar-formatted value.
- Multiple quotes may map to one issue key; the user selects the active quote for that issue. The lowest valid current quote is preselected and clearly labeled, never silently treated as best.
- Duplicate quote_id rows use the first valid row and report later rows. Costs must be finite and greater than zero.
- A new import replaces the current workspace only after validation and confirmation; it never silently appends.
- Quotes for unknown, operational, or safety issue keys are rejected from automated funding and reported. A quote attaches to exactly one issue key, so one project can never be funded twice.
- low_estimate and high_estimate are display-only in the MVP. Budgeting uses estimated_cost.
- A downloadable template and synthetic sample are bundled.

Limits: 5 MB and 5,000 rows per file. Valid rows continue when other rows fail.

## Taxonomy

| Key | Lane | Examples | Funding behavior |
| --- | --- | --- | --- |
| showers | capex | hot water, water pressure, shower drain | eligible |
| hvac | capex | AC, heater, thermostat, rattling unit | eligible |
| bathroom | capex | grout, fixtures, vanity, toilet | eligible |
| sleep | capex | mattress, blackout curtains, room insulation | eligible |
| wifi | capex | access points, dead zones, infrastructure | eligible |
| electrical | capex | outlets, charging, non-hazard lighting | eligible |
| flooring | capex | carpet, tile, damaged floor | eligible |
| common-areas | capex | lobby, hallway, breakfast seating | eligible |
| exterior-parking | capex | facade, signage, parking surface | eligible |
| accessibility | safety | ramp, grab bar, blocked accessible route | pinned manual review |
| safety | safety | lock, handrail, exposed wire, gas/CO smell, fire exit, mold | pinned manual review |
| staff-service | operational | rude staff, slow check-in | never funded |
| housekeeping | operational | missed cleaning, towel service | never funded |
| food-service | operational | breakfast quality, menu, wait time | never funded |
| pricing-policy | operational | resort fee, refund, deposit | never funded |

A review can contribute to multiple issues, but each issue counts at most once per review. For category share, a review's weight is split equally across its matched capex issue keys; displayed mention counts remain distinct whole-review counts. Positive-only text does not count because taxonomy phrases are complaint-specific. The MVP intentionally does not infer grammatical negation: an ambiguous sentence that contains a complaint phrase is counted, favoring visible false positives over hidden safety or property reports.

## Deterministic scoring contract

All component scores are 0-100. The reference date is the newest valid review_date in the imported dataset, never the current clock.

Property setup requires roomCount as a positive integer before analysis.

For a review matching N capex issue keys, each issue receives weight 1/N. Safety and operational matches each receive an unsplit weight of 1 because they are displayed in separate lanes. weightedReviewShare is the sum of an issue's per-review weights divided by all valid imported reviews, including positive/no-complaint reviews.

- frequency = min(100, 100 * weightedReviewShare / 0.12).
- severity = the mean across contributing reviews of that review's highest phrase weight for this issue, where mild=40, material=70, stay-failure=90, safety=100.
- ratingDrag = min(100, max(0, overallAverageRating - issueAverageRating) / 2 * 100).
- recency = 100 * mean(exp(-ln(2) * ageDays / 180)).
- confidence = 100 * (0.60 * min(1, distinctReviews/8) + 0.25 * min(1, distinctMonths/3) + 0.15 * min(1, distinctSources/2)). A missing source is the literal source bucket unknown.
- guestImpact = 0.40*frequency + 0.25*severity + 0.20*ratingDrag + 0.15*recency.
- priorityScore = guestImpact * (0.55 + 0.45*confidence/100).
- costEfficiency = 100 / (1 + estimatedCost/roomCount/1000) when a quote exists; otherwise null. It is display-only in the MVP.

Every component and final score is rounded to two decimal places with JavaScript Math.round((value + Number.EPSILON) * 100) / 100 before serialization. Golden fixtures use those serialized numbers.

Non-safety issues with fewer than 3 distinct reviews are capped at 44. Stable sort order and action thresholds use the rounded priorityScore: safety pinned first, then priorityScore descending, distinct review count descending, then issue key ascending. Each detected issue has a unique key of category key plus canonical topic key, for example common-areas:hallway-noise and flooring:lobby-carpet; a phrase belongs to exactly one canonical topic to avoid ambiguous double classification.

Confidence bands use rounded confidence: High >=75, Medium >=50 and <75, Low <50.

Actions are mutually exclusive and evaluated in this order:

- Review manually: any safety/accessibility signal. Pinned above ranked work, excluded from automated budget, and never shown as Can wait.
- Operational follow-up: every operational issue regardless of score. It is excluded from quote prompts and automated funding.
- Fix first: capex priorityScore >=65 with a current active quote.
- Get quote: capex priorityScore >=45 with no current chosen quote, including when the chosen quote is stale even if another current quote exists.
- Plan next: capex priorityScore >=45 and <65 with a current chosen quote.
- Can wait: capex priorityScore <45.

A quote is current when quoted_date is present and no more than 180 days older than the dataset reference date. A missing quoted_date is stale. Stale quotes remain visible but are never used for allocation.

Budget allocation considers only Fix first items, in stable priority order, and includes an item only when its full current active estimate fits. It skips items that do not fit and never fills spare budget with Plan next or Can wait work.

## Synthetic golden fixture

Harborlight Hotel is fictional and labeled synthetic: Monterey, California; 84 rooms; 412 committed static reviews; six quotes; 60,000 dollar budget. Golden results are committed with issue keys, exact component scores, actions, ordering, and funded status. CI compares engine output byte-for-byte and fails if any fixture or expected-output file is missing or empty. The six sample quotes include four primary capital quotes, one alternate current capital quote, and one rejected operational quote used to test validation.

Expected visible order:

1. safety:loose-stair-handrail: 1 review, Review manually, pinned, never auto-funded.
2. showers:hot-water: 38 reviews, 18,000 dollars, Fix first, funded.
3. hvac:room-units: 27 reviews, 31,000 dollars, Fix first, funded.
4. wifi:reliability: 21 reviews, no quote, Get quote.
5. common-areas:hallway-noise: 15 reviews, 42,000 dollars, Plan next.
6. flooring:lobby-carpet: 6 reviews, 9,000 dollars, Can wait.

The plan spends 49,000 dollars. It leaves 11,000 unallocated instead of funding low-priority carpet.

## Acceptance criteria

Valid CSVs analyze without reload. Partial invalid data reports rejected rows. Positive mentions do not create complaints. Rankings are deterministic and auditable. Safety signals pin to manual review. Budget never exceeds its limit or funds unquoted/non-capex work. Imported text is escaped. Core workflows work by keyboard and at 375px. The sample, import, evidence, budget, export, and print flows have no console errors.
