"use client";

import Papa from "papaparse";
import { type ChangeEvent, useEffect, useMemo, useState } from "react";
import { analyzeRenovations } from "@/lib/analysis";
import { sampleProperty, sampleQuotes, sampleReviews } from "@/lib/sample";
import type { Quote, Review } from "@/lib/types";

type Issue = ReturnType<typeof analyzeRenovations>["issues"][number];

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const actionLabels: Record<string, string> = {
  "review-manually": "Review manually",
  "operational-follow-up": "Operational follow-up",
  "fix-first": "Fix first",
  "get-quote": "Get quote",
  "plan-next": "Plan next",
  "can-wait": "Can wait",
  "Review manually": "Review manually",
  "Operational follow-up": "Operational follow-up",
  "Fix first": "Fix first",
  "Get quote": "Get quote",
  "Plan next": "Plan next",
  "Can wait": "Can wait",
};

function actionLabel(value: string) {
  return actionLabels[value] ?? value;
}

function actionClass(value: string) {
  return value.toLowerCase().replaceAll(" ", "-");
}

function parseMoney(value: string) {
  return Number(value.replace(/[$,\s]/g, ""));
}

function isIsoDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
}

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_ROWS = 5000;
type RejectedRow = { file: "reviews" | "quotes"; row: number; reason: string };

function parseCsv<T extends Record<string, string>>(file: File) {
  return new Promise<Papa.ParseResult<T>>((resolve, reject) => {
    Papa.parse<T>(file, {
      header: true,
      skipEmptyLines: "greedy",
      complete: resolve,
      error: reject,
    });
  });
}

export default function Home() {
  const [budget, setBudget] = useState<number>(sampleProperty.budget);
  const [reviews, setReviews] = useState<Review[]>(sampleReviews);
  const [quotes, setQuotes] = useState<Quote[]>(sampleQuotes);
  const [selected, setSelected] = useState<Issue | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [reviewFile, setReviewFile] = useState<File | null>(null);
  const [quoteFile, setQuoteFile] = useState<File | null>(null);
  const [importStatus, setImportStatus] = useState("");
  const [importError, setImportError] = useState("");
  const [rejectedRows, setRejectedRows] = useState<RejectedRow[]>([]);
  const [propertyName, setPropertyName] = useState<string>(sampleProperty.name);

  const analysis = useMemo(
    () =>
      analyzeRenovations({
        reviews,
        quotes,
        roomCount: sampleProperty.roomCount,
        budget,
      }),
    [budget, quotes, reviews],
  );

  const visibleIssues = analysis.issues.filter((issue) => issue.lane !== "operational");
  const operationalIssues = analysis.issues.filter((issue) => issue.lane === "operational");
  const capitalIssues = analysis.issues.filter((issue) => issue.lane === "capex");
  const topIssue = capitalIssues.find((issue) => issue.funded) ?? capitalIssues[0] ?? visibleIssues[0];
  const selectedReviews = selected
    ? reviews.filter((review) => selected.reviewIds.includes(review.id)).slice(0, 4)
    : [];

  useEffect(() => {
    if (!selected && !importOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelected(null);
        setImportOpen(false);
      }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [importOpen, selected]);

  function exportPlan() {
    const rows = [
      ["issue_key", "project", "action", "priority_score", "review_count", "cost", "funded"],
      ...analysis.issues.map((issue) => [
        issue.key,
        issue.label,
        actionLabel(issue.action),
        issue.priorityScore,
        issue.reviewCount,
        issue.selectedQuote?.estimatedCost ?? "",
        issue.funded ? "yes" : "no",
      ]),
    ];
    const csv = rows
      .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "renovateiq-plan.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function importData() {
    setImportError("");
    setImportStatus("");
    setRejectedRows([]);

    if (!reviewFile) {
      setImportError("Choose a guest review CSV first.");
      return;
    }
    if (reviewFile.size > MAX_FILE_SIZE || (quoteFile && quoteFile.size > MAX_FILE_SIZE)) {
      setImportError("Each CSV must be 5 MB or smaller. Your existing workspace was not changed.");
      return;
    }

    try {
      const parsedReviews = await parseCsv<Record<string, string>>(reviewFile);
      if (parsedReviews.data.length > MAX_ROWS) {
        setImportError("Review CSVs may contain at most 5,000 data rows. Your existing workspace was not changed.");
        return;
      }

      const rejected: RejectedRow[] = [];
      const reviewParseErrors = new Map<number, string>();
      parsedReviews.errors.forEach((error) => {
        if (typeof error.row === "number") reviewParseErrors.set(error.row, error.message);
        else rejected.push({ file: "reviews", row: 1, reason: error.message });
      });
      const nextReviews: Review[] = parsedReviews.data.flatMap((row, index): Review[] => {
        const rowNumber = index + 2;
        const parserError = reviewParseErrors.get(index);
        if (parserError) {
          rejected.push({ file: "reviews", row: rowNumber, reason: parserError });
          return [];
        }
        const id = row.review_id?.trim() ?? "";
        const date = row.review_date?.trim() ?? "";
        const text = row.review_text?.trim() ?? "";
        const rawRating = row.rating?.trim() ?? "";
        const rawScale = row.rating_scale?.trim() ?? "";
        const rating = rawRating === "" ? Number.NaN : Number(rawRating);
        const ratingScale = rawScale === "" ? 5 : Number(rawScale);

        let reason = "";
        if (!id) reason = "review_id is required";
        else if (!isIsoDate(date)) reason = "review_date must be a real YYYY-MM-DD date";
        else if (!text) reason = "review_text is required";
        else if (!rawRating || !Number.isFinite(rating)) reason = "rating must be numeric";
        else if (![5, 10].includes(ratingScale)) reason = "rating_scale must be 5 or 10";
        else if (rating <= 0 || rating > ratingScale) reason = `rating must be greater than 0 and at most ${ratingScale}`;

        if (reason) {
          rejected.push({ file: "reviews", row: rowNumber, reason });
          return [];
        }

        return [{
          id,
          date,
          text,
          rating,
          ratingScale: ratingScale as 5 | 10,
          source: row.source?.trim() || "unknown",
          roomType: row.room_type?.trim() || undefined,
          stayType: row.stay_type?.trim() || undefined,
        }];
      });

      if (!nextReviews.length) {
        setRejectedRows(rejected);
        setImportError("No valid review rows were found. Your existing workspace was not changed.");
        return;
      }

      let nextQuotes: Quote[] = [];
      if (quoteFile) {
        const parsedQuotes = await parseCsv<Record<string, string>>(quoteFile);
        if (parsedQuotes.data.length > MAX_ROWS) {
          setImportError("Quote CSVs may contain at most 5,000 data rows. Your existing workspace was not changed.");
          return;
        }

        const quoteParseErrors = new Map<number, string>();
        parsedQuotes.errors.forEach((error) => {
          if (typeof error.row === "number") quoteParseErrors.set(error.row, error.message);
          else rejected.push({ file: "quotes", row: 1, reason: error.message });
        });
        nextQuotes = parsedQuotes.data.flatMap((row, index): Quote[] => {
          const rowNumber = index + 2;
          const parserError = quoteParseErrors.get(index);
          if (parserError) {
            rejected.push({ file: "quotes", row: rowNumber, reason: parserError });
            return [];
          }
          const id = row.quote_id?.trim() ?? "";
          const issueKey = row.issue_key?.trim() ?? "";
          const projectName = row.project_name?.trim() ?? "";
          const quotedDate = row.quoted_date?.trim() || undefined;
          const estimatedCost = parseMoney(row.estimated_cost?.trim() ?? "");

          let reason = "";
          if (!id) reason = "quote_id is required";
          else if (!issueKey) reason = "issue_key is required";
          else if (!projectName) reason = "project_name is required";
          else if (!Number.isFinite(estimatedCost) || estimatedCost <= 0) reason = "estimated_cost must be greater than 0";
          else if (quotedDate && !isIsoDate(quotedDate)) reason = "quoted_date must be a real YYYY-MM-DD date";

          if (reason) {
            rejected.push({ file: "quotes", row: rowNumber, reason });
            return [];
          }

          return [{
            id,
            issueKey,
            projectName,
            estimatedCost,
            quotedDate,
            vendor: row.vendor?.trim() || undefined,
            notes: row.notes?.trim() || undefined,
          }];
        });
      }

      analyzeRenovations({
        reviews: nextReviews,
        quotes: nextQuotes,
        roomCount: sampleProperty.roomCount,
        budget,
      });

      setReviews(nextReviews);
      setQuotes(nextQuotes);
      setRejectedRows(rejected);
      setPropertyName(reviewFile.name.replace(/\.csv$/i, ""));
      setImportStatus(
        `Imported ${nextReviews.length} reviews and ${nextQuotes.length} quotes locally. ${rejected.length} rejected rows are listed below.`,
      );
    } catch {
      setImportError("The files could not be safely analyzed. Check the CSV format and rejected rows; your existing workspace was not changed.");
    }
  }

  const reviewSources = new Set(reviews.map((review) => review.source ?? "unknown")).size;
  const complaintCoverage = Math.min(
    100,
    Math.round(
      capitalIssues
        .filter((issue) => issue.funded)
        .reduce((sum, issue) => sum + issue.reviewCount, 0) /
        Math.max(1, capitalIssues.reduce((sum, issue) => sum + issue.reviewCount, 0)) *
        100,
    ),
  );

  return (
    <div className="shell">
      <aside className="sidebar">
        <a className="brand" href="#overview" aria-label="RenovateIQ home">
          <span>R</span>
          <div><strong>RenovateIQ</strong><small>Capital clarity</small></div>
        </a>
        <nav aria-label="Primary navigation">
          <a className="active" href="#overview">Overview</a>
          <a href="#plan">Renovation plan</a>
          <a href="#insights">Guest insights</a>
          <a href="#methodology">Methodology</a>
        </nav>
        <div className="privacy-note">
          <i aria-hidden="true" />
          <strong>Private by design</strong>
          <p>Your imported files stay in this browser.</p>
        </div>
      </aside>

      <main id="overview">
        <header className="topbar">
          <div>
            <span className="eyebrow">{propertyName === sampleProperty.name ? "Synthetic demo property" : "Browser workspace"}</span>
            <h1>{propertyName}</h1>
            <small>{propertyName === sampleProperty.name ? `${sampleProperty.location} · ${sampleProperty.roomCount} rooms` : `${sampleProperty.roomCount} rooms · imported workspace`}</small>
          </div>
          <div className="actions">
            <button className="secondary" type="button" onClick={() => window.print()}>Print plan</button>
            <button className="secondary" type="button" onClick={exportPlan}>Export plan</button>
            <button className="primary" type="button" onClick={() => setImportOpen(true)}>Import data</button>
          </div>
        </header>

        <section className="demo-banner" aria-label="Privacy and sample data notice">
          <b aria-hidden="true">i</b>
          <p><strong>{propertyName === sampleProperty.name ? "Synthetic sample data" : "Local analysis"}</strong>
          {propertyName === sampleProperty.name
            ? "All reviews and contractor quotes are fictional."
            : "Your files were parsed and analyzed without being uploaded."}</p>
        </section>

        {topIssue ? (
          <section className="hero">
            <div>
              <span className="eyebrow">{topIssue.funded ? "Top funded capital signal" : "Top capital signal"}</span>
              <h2>{topIssue.label} leads the guest-impact ranking.</h2>
              <p>{topIssue.rationale.join(" ")}</p>
              <dl>
                <div><dt>Current quote</dt><dd>{topIssue.selectedQuote ? currency.format(topIssue.selectedQuote.estimatedCost) : "Quote needed"}</dd></div>
                <div><dt>Guest reviews</dt><dd>{topIssue.reviewCount}</dd></div>
                <div><dt>Confidence</dt><dd>{topIssue.confidenceBand}</dd></div>
              </dl>
              <button type="button" className="link-button" onClick={() => setSelected(topIssue)}>View evidence</button>
            </div>
            <div className="score" aria-label={`Priority score ${topIssue.priorityScore} out of 100`}>
              <span>Priority</span><strong>{Math.round(topIssue.priorityScore)}</strong><small>out of 100</small>
            </div>
          </section>
        ) : null}

        <section className="metrics" aria-label="Analysis summary">
          <article><span>Reviews analyzed</span><strong>{analysis.reviewCount}</strong><small>{reviewSources} review sources</small></article>
          <article><span>Average rating</span><strong>{analysis.averageRating.toFixed(1)}</strong><small>Normalized to five points</small></article>
          <article><span>Recurring issues</span><strong>{capitalIssues.length}</strong><small>{capitalIssues.filter((issue) => issue.confidenceBand === "High").length} high-confidence</small></article>
          <article className="metric-accent"><span>Negative feedback addressed</span><strong>{complaintCoverage}%</strong><small>Within selected budget</small></article>
        </section>

        <section className="workspace" id="plan">
          <div className="panel priority-panel">
            <div className="section-head">
              <div><span className="eyebrow">Renovation plan</span><h2>Ranked by guest impact</h2></div>
              <small>Reference date {analysis.referenceDate}</small>
            </div>
            <div className="issue-list">
              {visibleIssues.map((issue, index) => (
                <button
                  className="issue-row"
                  data-testid="recommendation-card"
                  key={issue.key}
                  type="button"
                  aria-label={`View evidence for ${issue.label}`}
                  onClick={() => setSelected(issue)}
                >
                  <span className="rank">{issue.lane === "safety" ? "!" : index}</span>
                  <span className="issue-name"><strong>{issue.label}</strong><small>{issue.reviewCount} supporting reviews</small></span>
                  <span className="impact"><small>Impact</small><i><b style={{ width: `${issue.priorityScore}%` }} /></i><strong>{Math.round(issue.priorityScore)}</strong></span>
                  <span className="quote"><small>Quote</small><strong>{issue.selectedQuote ? currency.format(issue.selectedQuote.estimatedCost) : "Needed"}</strong></span>
                  <span className={`badge ${actionClass(actionLabel(issue.action))}`}>{actionLabel(issue.action)}</span>
                  <span aria-hidden="true">&gt;</span>
                </button>
              ))}
            </div>
          </div>

          <aside className="panel budget-panel">
            <div className="section-head">
              <div><span className="eyebrow">Scenario</span><h2>Working budget</h2></div><b className="live">Live</b>
            </div>
            <label htmlFor="budget"><span>Available capital</span><strong>{currency.format(budget)}</strong></label>
            <input id="budget" aria-label="Renovation budget" type="range" min="15000" max="125000" step="5000" value={budget}
              onChange={(event: ChangeEvent<HTMLInputElement>) => setBudget(Number(event.target.value))} />
            <div className="range"><span>$15k</span><span>$125k</span></div>
            <div className="allocation">
              {capitalIssues.filter((issue) => issue.funded && issue.selectedQuote).map((issue) => (
                <i key={issue.key} style={{ width: `${issue.selectedQuote!.estimatedCost / budget * 100}%` }} title={issue.label} />
              ))}
            </div>
            <ul className="funded-list">
              {capitalIssues.filter((issue) => issue.funded).map((issue) => (
                <li key={issue.key}><span>{issue.label}</span><strong>{currency.format(issue.selectedQuote?.estimatedCost ?? 0)}</strong></li>
              ))}
            </ul>
            <div className="total"><span>Planned spend</span><strong data-testid="planned-spend">{currency.format(analysis.plannedSpend)}</strong></div>
            <div className="remaining"><span>Unallocated</span><strong>{currency.format(analysis.remainingBudget)}</strong></div>
            <p className="fine-print">Prioritization guidance only. Verify safety, scope, pricing, and code requirements with qualified professionals.</p>
          </aside>
        </section>

        {operationalIssues.length ? (
          <section className="panel operational-panel" aria-labelledby="operational-title">
            <div className="section-head">
              <div><span className="eyebrow">Separate operational lane</span><h2 id="operational-title">Operational follow-up</h2></div>
              <small>Never included in renovation funding</small>
            </div>
            <div className="issue-list">
              {operationalIssues.map((issue) => (
                <button
                  className="issue-row operational-row"
                  data-testid="recommendation-card"
                  key={issue.key}
                  type="button"
                  aria-label={`View evidence for ${issue.label}`}
                  onClick={() => setSelected(issue)}
                >
                  <span className="rank">O</span>
                  <span className="issue-name"><strong>{issue.label}</strong><small>{issue.reviewCount} supporting reviews</small></span>
                  <span className="impact"><small>Impact</small><i><b style={{ width: `${issue.priorityScore}%` }} /></i><strong>{Math.round(issue.priorityScore)}</strong></span>
                  <span className="quote"><small>Funding</small><strong>Excluded</strong></span>
                  <span className={`badge ${actionClass(actionLabel(issue.action))}`}>{actionLabel(issue.action)}</span>
                  <span aria-hidden="true">&gt;</span>
                </button>
              ))}
            </div>
          </section>
        ) : null}

        <section className="lower-grid" id="insights">
          <article className="panel">
            <div className="section-head"><div><span className="eyebrow">Guest signal</span><h2>Impact composition</h2></div></div>
            <div className="bar-chart">
              {capitalIssues.slice(0, 5).map((issue) => (
                <div key={issue.key}>
                  <span>{issue.label}</span>
                  <i><b style={{ width: `${issue.components.guestImpact}%` }} /></i>
                  <strong>{Math.round(issue.components.guestImpact)}</strong>
                </div>
              ))}
            </div>
          </article>
          <article className="panel health">
            <div className="section-head"><div><span className="eyebrow">Data health</span><h2>Transparent inputs</h2></div><strong>{analysis.rejectedQuoteIds.length ? "Check" : "Good"}</strong></div>
            <ul>
              <li><b>OK</b><span><strong>Deterministic analysis</strong><small>No model or API decides the ranking</small></span></li>
              <li><b>OK</b><span><strong>Review evidence retained</strong><small>Every score traces to source text</small></span></li>
              <li><b className="attention">!</b><span><strong>{capitalIssues.filter((issue) => !issue.selectedQuote).length} quote gaps</strong><small>Unquoted work is never auto-funded</small></span></li>
            </ul>
          </article>
        </section>

        <footer id="methodology"><strong>RenovateIQ</strong><span>Guest-led renovation prioritization. Data stays in your browser.</span></footer>
      </main>

      {selected ? (
        <div className="backdrop" onMouseDown={(event) => event.currentTarget === event.target && setSelected(null)}>
          <section className="drawer" role="dialog" aria-modal="true" aria-labelledby="evidence-title">
            <button className="close" type="button" aria-label="Close evidence" autoFocus onClick={() => setSelected(null)}>×</button>
            <span className={`badge ${actionClass(actionLabel(selected.action))}`}>{actionLabel(selected.action)}</span>
            <h2 id="evidence-title">{selected.label}</h2>
            <p>{selected.rationale.join(" ")}</p>
            <div className="drawer-metrics">
              <div><span>Priority</span><strong>{selected.priorityScore}</strong></div>
              <div><span>Reviews</span><strong>{selected.reviewCount}</strong></div>
              <div><span>Rating drag</span><strong>{selected.components.ratingDrag}</strong></div>
              <div><span>Confidence</span><strong>{selected.confidenceBand}</strong></div>
            </div>
            <h3>Representative evidence</h3>
            {selectedReviews.length ? selectedReviews.map((review) => (
              <blockquote key={review.id}><p>&quot;{review.text}&quot;</p><cite>{review.source ?? "Unknown source"} · {review.date}</cite></blockquote>
            )) : <p className="empty">No review excerpt is available for this signal.</p>}
            <div className="quote-box"><span>Active contractor quote</span><strong>{selected.selectedQuote ? currency.format(selected.selectedQuote.estimatedCost) : "No quote attached"}</strong></div>
          </section>
        </div>
      ) : null}

      {importOpen ? (
        <div className="backdrop centered" onMouseDown={(event) => event.currentTarget === event.target && setImportOpen(false)}>
          <section className="import-modal" role="dialog" aria-modal="true" aria-labelledby="import-title">
            <button className="close" type="button" aria-label="Close import" autoFocus onClick={() => setImportOpen(false)}>×</button>
            <span className="eyebrow">Browser-only CSV import</span>
            <h2 id="import-title">Analyze your property</h2>
            <p>Files are parsed locally. Each file is limited to 5 MB and 5,000 rows. Invalid rows never reach the analysis engine.</p>
            <label className="file">
              <strong>Guest reviews CSV</strong><small>Required: review_id, review_date, rating, review_text</small>
              <input type="file" accept=".csv,text/csv" onChange={(event) => setReviewFile(event.target.files?.[0] ?? null)} />
              <b>{reviewFile?.name ?? "Choose file"}</b>
            </label>
            <label className="file">
              <strong>Contractor quotes CSV</strong><small>Optional: quote_id, issue_key, project_name, estimated_cost</small>
              <input type="file" accept=".csv,text/csv" onChange={(event) => setQuoteFile(event.target.files?.[0] ?? null)} />
              <b>{quoteFile?.name ?? "Choose file"}</b>
            </label>
            {importError ? <p className="error" role="alert">{importError}</p> : null}
            {importStatus ? <p className="success" role="status">{importStatus}</p> : null}
            {rejectedRows.length ? (
              <div className="rejected" aria-label="Rejected CSV rows">
                <strong>Rejected rows ({rejectedRows.length})</strong>
                <ul>
                  {rejectedRows.slice(0, 20).map((item) => (
                    <li key={`${item.file}-${item.row}-${item.reason}`}>
                      <b>{item.file} row {item.row}</b>: {item.reason}
                    </li>
                  ))}
                </ul>
                {rejectedRows.length > 20 ? <small>Showing the first 20 rejected rows.</small> : null}
              </div>
            ) : null}
            <div className="modal-actions">
              <button className="secondary" type="button" onClick={() => setImportOpen(false)}>Cancel</button>
              <button className="primary" type="button" onClick={importData}>Analyze files</button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
