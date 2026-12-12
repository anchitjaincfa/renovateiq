"use client";

import Papa from "papaparse";
import { type ChangeEvent, useEffect, useMemo, useState } from "react";
import { analyzeRenovations } from "@/lib/analysis";
import { sampleProperty, sampleQuotes, sampleReviews } from "@/lib/sample";

type Review = {
  id: string;
  date: string;
  rating: number;
  ratingScale?: number;
  text: string;
  source?: string;
  roomType?: string;
  stayType?: string;
};

type Quote = {
  id: string;
  issueKey: string;
  projectName: string;
  estimatedCost: number;
  quotedDate?: string;
  vendor?: string;
  lowEstimate?: number;
  highEstimate?: number;
  notes?: string;
};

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
  const [budget, setBudget] = useState(sampleProperty.budget);
  const [reviews, setReviews] = useState<Review[]>(sampleReviews);
  const [quotes, setQuotes] = useState<Quote[]>(sampleQuotes);
  const [selected, setSelected] = useState<Issue | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [reviewFile, setReviewFile] = useState<File | null>(null);
  const [quoteFile, setQuoteFile] = useState<File | null>(null);
  const [importStatus, setImportStatus] = useState("");
  const [importError, setImportError] = useState("");
  const [propertyName, setPropertyName] = useState(sampleProperty.name);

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

  const visibleIssues = analysis.issues
    .filter((issue) => issue.lane !== "operational")
    .slice(0, 6);
  const capitalIssues = visibleIssues.filter((issue) => issue.lane === "capex");
  const topIssue = capitalIssues[0] ?? visibleIssues[0];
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
      ...visibleIssues.map((issue) => [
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
    if (!reviewFile) {
      setImportError("Choose a guest review CSV first.");
      return;
    }

    try {
      const parsedReviews = await parseCsv<Record<string, string>>(reviewFile);
      const invalid: number[] = [];
      const nextReviews = parsedReviews.data.flatMap((row, index) => {
        const id = row.review_id?.trim();
        const date = row.review_date?.trim();
        const text = row.review_text?.trim();
        const rating = Number(row.rating);
        const ratingScale = row.rating_scale ? Number(row.rating_scale) : 5;
        if (!id || !date || !text || !Number.isFinite(rating) || ![5, 10].includes(ratingScale)) {
          invalid.push(index + 2);
          return [];
        }
        return [{
          id,
          date,
          text,
          rating,
          ratingScale,
          source: row.source?.trim() || "unknown",
          roomType: row.room_type?.trim() || undefined,
          stayType: row.stay_type?.trim() || undefined,
        }];
      });

      if (!nextReviews.length) {
        setImportError("No valid review rows were found. Required headers: review_id, review_date, rating, review_text.");
        return;
      }

      let nextQuotes: Quote[] = [];
      let invalidQuotes = 0;
      if (quoteFile) {
        const parsedQuotes = await parseCsv<Record<string, string>>(quoteFile);
        nextQuotes = parsedQuotes.data.flatMap((row) => {
          const estimatedCost = parseMoney(row.estimated_cost ?? "");
          if (!row.quote_id?.trim() || !row.issue_key?.trim() || !row.project_name?.trim() || !(estimatedCost > 0)) {
            invalidQuotes += 1;
            return [];
          }
          return [{
            id: row.quote_id.trim(),
            issueKey: row.issue_key.trim(),
            projectName: row.project_name.trim(),
            estimatedCost,
            quotedDate: row.quoted_date?.trim() || undefined,
            vendor: row.vendor?.trim() || undefined,
            notes: row.notes?.trim() || undefined,
          }];
        });
      }

      setReviews(nextReviews);
      setQuotes(nextQuotes);
      setPropertyName(reviewFile.name.replace(/\.csv$/i, ""));
      setImportStatus(
        `Analyzed ${nextReviews.length} reviews and ${nextQuotes.length} quotes in this browser. ${invalid.length + invalidQuotes} invalid rows were skipped.`,
      );
      setTimeout(() => setImportOpen(false), 900);
    } catch {
      setImportError("The CSV could not be read. Check that it is a UTF-8 comma-separated file.");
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
            <small>{sampleProperty.location} · {sampleProperty.roomCount} rooms</small>
          </div>
          <div className="actions">
            <button className="secondary" type="button" onClick={() => window.print()}>Print plan</button>
            <button className="secondary" type="button" onClick={exportPlan}>Export plan</button>
            <button className="primary" type="button" onClick={() => setImportOpen(true)}>Import data</button>
          </div>
        </header>

        <section className="demo-banner" aria-label="Privacy and sample data notice">
          <b>&</b>
          <p><strong>{propertyName === sampleProperty.name ? "Synthetic demonstration" : "Local analysis"}</strong>
          {propertyName === sampleProperty.name
            ? "All reviews and contractor quotes are fictional."
            : "Your files were parsed and analyzed without being uploaded."}</p>
        </section>

        {topIssue ? (
          <section className="hero">
            <div>
              <span className="eyebrow">Best use of the current budget</span>
              <h2>{topIssue.label} should lead the plan.</h2>
              <p>{topIssue.rationale}</p>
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
                  onClick={() => setSelected(issue)}
                >
                  <span className="rank">{issue.lane === "safety" ? "!" : index}</span>
                  <span className="issue-name"><strong>{issue.label}</strong><small>{issue.reviewCount} supporting reviews</small></span>
                  <span className="impact"><small>Impact</small><i><b style={{ width: `${issue.priorityScore}%` }} /></i><strong>{Math.round(issue.priorityScore)}</strong></span>
                  <span className="quote"><small>Quote</small><strong>{issue.selectedQuote ? currency.format(issue.selectedQuote.estimatedCost) : "Needed"}</strong></span>
                  <span className={`badge ${actionClass(actionLabel(issue.action))}`}>{actionLabel(issue.action)}</span>
                  <span aria-hidden="true">:</span>
                </button>
              ))}
            </div>
          </div>

          <aside className="panel budget-panel">
            <div className="section-head">
              <div><span className="eyebrow">Scenario</span><h2>Working budget</h2></div><b className="live">Live</b>
            </div>
            <label htmlFor="budget"><span>Available capital</span><strong>{currency.format(budget)}</strong></label>
            <input id="budget" type="range" min="15000" max="125000" step="5000" value={budget}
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
              <li><b></b><span><strong>Deterministic analysis</strong><small>No model or API decides the ranking</small></span></li>
              <li><b></b><span><strong>Review evidence retained</strong><small>Every score traces to source text</small></span></li>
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
            <p>{selected.rationale}</p>
            <div className="drawer-metrics">
              <div><span>Priority</span><strong>{selected.priorityScore}</strong></div>
              <div><span>Reviews</span><strong>{selected.reviewCount}</strong></div>
              <div><span>Rating drag</span><strong>{selected.components.ratingDrag}</strong></div>
              <div><span>Confidence</span><strong>{selected.confidenceBand}</strong></div>
            </div>
            <h3>Representative evidence</h3>
            {selectedReviews.length ? selectedReviews.map((review) => (
              <blockquote key={review.id}><p>{review.text}</p><cite>{review.source ?? "Unknown source"} · {review.date}</cite></blockquote>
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
            <p>Files are parsed locally. Valid rows are analyzed even when other rows are skipped.</p>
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
