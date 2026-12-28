import { useEffect, useRef, useState } from "react";
import type * as React from "react";
import type { Submission, SubmissionStatus } from "@itafika/core";

import { LIST_LIMIT, approveSubmission, getReviewData, listSubmissions, rejectSubmission, removeRate } from "./api.js";
import { formatDate, safeLink } from "./format.js";
import { searchRates, summarize } from "./summary.js";
import type { ReviewSummary } from "./summary.js";
import { toReferenceData } from "./types.js";
import type { ReferenceData } from "./types.js";
import { Banner, Button, Panel, classNames, useAction, useAsync } from "./ui.js";

type Tab = SubmissionStatus | "prices";
const TABS: Array<[tab: Tab, label: string]> = [
  ["pending", "Waiting"],
  ["approved", "Approved"],
  ["rejected", "Rejected"],
  ["prices", "Listed prices"],
];
const REASONS = ["The price is wrong", "The place is wrong", "We already have it", "I can't tell if it's true"];
const REMOVAL_REASONS = ["They no longer offer it", "The price is wrong", "The route is wrong", "The weight limit is wrong"];
const PAGE_SIZE = 20;

/** Itafika's own page for deciding on suggestions. Cloudflare Access signs the reviewer in first (ADR 0029). */
export function Review() {
  const { value, error, refresh } = useAsync(async () => toReferenceData(await getReviewData()), []);
  if (!value) return error ? <Banner tone="danger">{error}</Banner> : <Banner>Loading…</Banner>;
  return <Suggestions reference={value} refreshReference={refresh} />;
}

function Suggestions({ reference, refreshReference }: { reference: ReferenceData; refreshReference: () => Promise<void> }) {
  const [tab, setTab] = useState<Tab>("pending");
  const status = tab === "prices" ? "pending" : tab;
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [done, setDone] = useState("");
  const { value, loading, error, refresh } = useAsync(() => listSubmissions(status), [status]);

  // The card that had focus is gone after a decision, so focus moves to what happened.
  const message = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (done) message.current?.focus({ preventScroll: true });
  }, [done]);

  const all = value?.submissions ?? [];
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const items = all
    .map((submission) => ({ submission, summary: summarize(submission, reference, status === "pending" ? all : []) }))
    .filter(({ submission, summary }) => {
      const searched = [summary.title, summary.price, ...summary.lines, submission.submitted_by].join(" ").toLowerCase();
      return words.every((word) => searched.includes(word));
    });

  return (
    <>
      <div className="review-bar">
        <div className="tabs" role="group" aria-label="Show suggestions">
          {TABS.map(([name, label]) => (
            <button
              key={name}
              type="button"
              aria-pressed={name === tab}
              onClick={() => {
                setTab(name);
                setQuery("");
                setLimit(PAGE_SIZE);
                setDone("");
              }}
            >
              {label}
              {name === "pending" && status === "pending" && all.length > 0 ? ` (${all.length}${all.length >= LIST_LIMIT ? "+" : ""})` : ""}
            </button>
          ))}
        </div>
        {tab !== "prices" && all.length > 5 ? (
          <input
            className="input"
            type="search"
            aria-label="Search suggestions"
            placeholder="Search a town, transporter or name"
            autoComplete="off"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        ) : null}
      </div>
      <p ref={message} role="status" tabIndex={-1} className={classNames("review-done", !done && "empty")}>
        {done}
      </p>
      {tab === "prices" ? <ListedPrices reference={reference} refresh={refreshReference} onDone={setDone} /> : suggestions()}
    </>
  );

  function suggestions() {
    return (
      <>
        {error ? <Banner tone="danger">{error}</Banner> : null}
        {loading && !value ? <Banner>Loading…</Banner> : null}
        {value && items.length === 0 ? (
          <Panel>
            <p>{query ? `Nothing matches “${query.trim()}”.` : status === "pending" ? "Nothing is waiting for you." : "Nothing here yet."}</p>
          </Panel>
        ) : null}
        {items.length > 0 ? (
          <ul className="suggestions">
            {items.slice(0, limit).map(({ submission, summary }) => (
              <Suggestion
                key={submission.id}
                submission={submission}
                summary={summary}
                onDone={async (outcome) => {
                  setDone(`${outcome}: ${summary.title}`);
                  await Promise.all([refresh(), outcome === "Approved" ? refreshReference() : null]);
                }}
              />
            ))}
          </ul>
        ) : null}
        {items.length > limit ? (
          <div className="actions">
            <Button onClick={() => setLimit(limit + PAGE_SIZE)}>Show more</Button>
          </div>
        ) : null}
      </>
    );
  }
}

/** Finds a listed price and removes it, for one that is wrong or no longer offered (ADR 0040). */
function ListedPrices({
  reference,
  refresh,
  onDone,
}: {
  reference: ReferenceData;
  refresh: () => Promise<void>;
  onDone: (message: string) => void;
}) {
  const [query, setQuery] = useState("");
  const found = searchRates(reference, query);
  return (
    <>
      <input
        className="input"
        type="search"
        aria-label="Search listed prices"
        placeholder="Town, office or transporter"
        autoComplete="off"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {query.trim() ? (
        <p role="status">
          {found.length === 0 ? "No listed price matches." : found.length > PAGE_SIZE ? `Showing ${PAGE_SIZE} of ${found.length}. Add a word to narrow it down.` : `${found.length} found`}
        </p>
      ) : null}
      <ul className="suggestions">
        {found.slice(0, PAGE_SIZE).map((item) => (
          <ListedPrice
            key={[item.rate.provider_id, item.rate.origin_zone_id, item.rate.destination_zone_id, item.rate.max_weight_kg].join("|")}
            {...item}
            onRemoved={async () => {
              onDone(`Removed: ${item.title}, ${item.lines[0]}`);
              await refresh();
            }}
          />
        ))}
      </ul>
    </>
  );
}

function ListedPrice({ rate, title, price, lines, onRemoved }: ReturnType<typeof searchRates>[number] & { onRemoved: () => Promise<void> }) {
  const { busy, error, run } = useAction();
  const [removing, setRemoving] = useState(false);
  return (
    <li className="panel">
      <div className="suggestion-head">
        <h2>{title}</h2>
        <p>{price}</p>
      </div>
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      <p className="muted">
        <Source text={rate.source} />
        {rate.checked_on ? `, checked ${formatDate(rate.checked_on)}` : ""}
      </p>
      {error ? <Banner tone="danger">{error}</Banner> : null}
      <div className="actions" role="group" aria-label={removing ? `Why remove ${title}?` : title}>
        {removing ? (
          <>
            <p>Why?</p>
            {REMOVAL_REASONS.map((note) => (
              <Button
                key={note}
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const { provider_id, origin_zone_id, destination_zone_id, max_weight_kg } = rate;
                    await removeRate({ provider_id, origin_zone_id, destination_zone_id, max_weight_kg, note });
                    await onRemoved();
                  })
                }
              >
                {note}
              </Button>
            ))}
            {/* Focus starts here, so pressing Enter twice can't remove a price. */}
            <button className="link" type="button" autoFocus disabled={busy} onClick={() => setRemoving(false)}>
              Cancel
            </button>
          </>
        ) : (
          <Button onClick={() => setRemoving(true)}>Remove</Button>
        )}
      </div>
    </li>
  );
}

function Suggestion({
  submission,
  summary,
  onDone,
}: {
  submission: Submission;
  summary: ReviewSummary;
  onDone: (outcome: "Approved" | "Rejected") => Promise<void>;
}) {
  const { busy, error, run } = useAction();
  const [rejecting, setRejecting] = useState(false);
  const { title, price, lines, changes, others, problem } = summary;
  const pending = submission.status === "pending";
  return (
    <li className="panel">
      <div className="suggestion-head">
        <h2>{title}</h2>
        {price ? <p>{price}</p> : null}
      </div>
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      {pending && changes.length > 0 ? (
        <ul className="changes">
          {changes.map((change) => (
            <li key={change}>{change}</li>
          ))}
        </ul>
      ) : null}
      {pending && others.length > 0 ? (
        <p>
          Same towns: {others.slice(0, 3).join("; ")}
          {others.length > 3 ? `; and ${others.length - 3} more` : ""}
        </p>
      ) : null}
      <p className="muted">
        <Source text={submission.source} /> ({submission.submitted_by}, {formatDate(submission.submitted_at)})
      </p>
      {submission.reviewed_at ? (
        <p className="muted">
          {submission.status === "approved" ? "Approved" : "Rejected"} by {submission.reviewed_by}, {formatDate(submission.reviewed_at)}
          {submission.review_note ? `: ${submission.review_note}` : ""}
        </p>
      ) : null}
      {pending && problem ? <Banner>{problem}</Banner> : null}
      {error ? <Banner tone="danger">{error}</Banner> : null}
      {pending ? (
        <div className="actions" role="group" aria-label={rejecting ? `Why reject ${title}?` : title}>
          {rejecting ? (
            <>
              <p>Why?</p>
              {REASONS.map((reason, index) => (
                <Button
                  key={reason}
                  autoFocus={index === 0}
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await rejectSubmission(submission.id, reason);
                      await onDone("Rejected");
                    })
                  }
                >
                  {reason}
                </Button>
              ))}
              <button className="link" type="button" disabled={busy} onClick={() => setRejecting(false)}>
                Cancel
              </button>
            </>
          ) : (
            <>
              {problem ? null : (
                <Button
                  kind="primary"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await approveSubmission(submission.id);
                      await onDone("Approved");
                    })
                  }
                >
                  Approve
                </Button>
              )}
              <Button disabled={busy} onClick={() => setRejecting(true)}>
                Reject
              </Button>
            </>
          )}
        </div>
      ) : null}
    </li>
  );
}

/** What the contributor wrote, with a web address in it made a link. */
function Source({ text }: { text: string }): React.ReactNode {
  const address = /https?:\/\/\S+/.exec(text)?.[0];
  const link = safeLink(address ?? null);
  if (!address || !link) return text;
  const [before, after] = text.split(address, 2);
  return (
    <>
      {before}
      <a href={link} target="_blank" rel="noopener noreferrer">
        {address}
      </a>
      {after}
    </>
  );
}
