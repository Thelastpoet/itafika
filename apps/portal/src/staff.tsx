import { useState } from "react";
import type * as React from "react";
import { PHYSICAL_TRACKING_STATUSES, canAdvanceTrackingStatus } from "@itafika/core";
import type { PhysicalTrackingStatus, ProviderBookingDetail as BookingDetail, ProviderBookingStatus, SubmissionStatus, SubmissionTarget } from "@itafika/core";

import {
  LIST_LIMIT,
  approveSubmission,
  getSubmission,
  listChangeLog,
  listSubmissions,
  providerAcceptBooking,
  providerAppendTrackingEvent,
  providerCreateSubmission,
  providerGetBooking,
  providerListBookings,
  providerMe,
  providerRejectBooking,
  rejectSubmission,
} from "./api.js";
import { CurrentPrice, EMPTY_PRICE, PriceFields } from "./contribute.js";
import { describeSubmission, formatDate, formatValue, humanize, providerName, safeLink, zoneName } from "./format.js";
import { PlaceField } from "./places.js";
import { findRate, rateDraft, zonesByUse } from "./submissions.js";
import type { PortalContext, RouteProps } from "./types.js";
import { Banner, Button, ChoiceField, Details, Form, Link, Panel, SelectField, Status, TextAreaField, TextField, useAction, useAsync } from "./ui.js";
import { validateRateForm } from "./validation.js";

const SUBMISSION_STATUSES: SubmissionStatus[] = ["pending", "approved", "rejected"];
const BOOKING_STATUSES: ProviderBookingStatus[] = ["pending", "accepted", "rejected", "expired"];
const TARGET_LABELS: Record<SubmissionTarget, string> = {
  rates: "Prices",
  zones: "Places",
  providers: "Transporters",
  modes: "Transport types",
};

function TokenForm({ label, submitLabel, onToken }: { label: string; submitLabel: string; onToken: (token: string) => void }) {
  const [token, setToken] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  return (
    <Form
      errors={errors}
      onSubmit={() => {
        if (token.trim()) onToken(token.trim());
        else setErrors({ token: "Enter the token you were given." });
      }}
    >
      <TextField
        label={label}
        name="token"
        type="password"
        spellCheck={false}
        hint="It is not saved. You will need it again if you reload the page."
        value={token}
        onChange={(event) => setToken(event.target.value)}
        error={errors.token}
      />
      <div className="actions">
        <Button kind="primary" type="submit">
          {submitLabel}
        </Button>
      </div>
    </Form>
  );
}

export function StaffSignIn({ context }: RouteProps) {
  return (
    <div className="sign-in">
      <Panel title="Reviewers">
        <TokenForm
          label="Reviewer token"
          submitLabel="Open review queue"
          onToken={(token) => {
            context.setModeratorToken(token);
            context.navigate("/staff/moderate");
          }}
        />
      </Panel>
      <Panel title="Transporters">
        <TokenForm
          label="Transporter token"
          submitLabel="Open transporter workspace"
          onToken={(token) => {
            context.setProviderToken(token);
            context.navigate("/staff/provider");
          }}
        />
      </Panel>
    </div>
  );
}

function ModeratorOnly({ context, children }: { context: PortalContext; children: (token: string) => React.ReactNode }) {
  if (context.moderatorToken) return children(context.moderatorToken);
  return (
    <Panel>
      <TokenForm label="Reviewer token" submitLabel="Sign in" onToken={context.setModeratorToken} />
    </Panel>
  );
}

function ProviderOnly({ context, children }: { context: PortalContext; children: (token: string) => React.ReactNode }) {
  if (context.providerToken) return children(context.providerToken);
  return (
    <Panel>
      <TokenForm label="Transporter token" submitLabel="Sign in" onToken={context.setProviderToken} />
    </Panel>
  );
}

function LoadState({ loading, error }: { loading: boolean; error: string | null }) {
  if (error) return <Banner tone="danger">{error}</Banner>;
  return loading ? <Banner>Loading…</Banner> : null;
}

function Filter<T extends string>({
  label,
  value,
  onChange,
  options,
  text,
}: {
  label: string;
  value: T | "";
  onChange: (value: T | "") => void;
  options: readonly T[];
  text: (value: T) => string;
}) {
  return (
    <SelectField label={label} value={value} onChange={(event) => onChange(event.target.value as T | "")}>
      <option value="">All</option>
      {options.map((option) => (
        <option key={option} value={option}>
          {text(option)}
        </option>
      ))}
    </SelectField>
  );
}

const TARGETS = Object.keys(TARGET_LABELS) as SubmissionTarget[];
const targetLabel = (target: SubmissionTarget) => TARGET_LABELS[target];

function Table({ headings, rows, empty }: { headings: string[]; rows: Array<{ key: React.Key; cells: React.ReactNode[] }>; empty: string }) {
  if (rows.length === 0) return <p className="muted">{empty}</p>;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {headings.map((heading) => (
              <th key={heading} scope="col">
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ key, cells }) => (
            <tr key={key}>
              {cells.map((cell, index) => (
                <td key={headings[index]}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length >= LIST_LIMIT ? <p className="muted">Only the first {LIST_LIMIT} are shown. Use the filters to narrow the list.</p> : null}
    </div>
  );
}

function SubmissionQueue({ context, token }: { context: PortalContext; token: string }) {
  const [status, setStatus] = useState<SubmissionStatus | "">("pending");
  const [target, setTarget] = useState<SubmissionTarget | "">("");
  const { value, loading, error, refresh } = useAsync(
    () => listSubmissions(token, { status: status || undefined, target: target || undefined }),
    [token, status, target],
  );
  return (
    <Panel>
      <div className="filters">
        <Filter label="Status" value={status} onChange={setStatus} options={SUBMISSION_STATUSES} text={humanize} />
        <Filter label="Type" value={target} onChange={setTarget} options={TARGETS} text={targetLabel} />
        <Button onClick={() => void refresh()} disabled={loading}>
          Refresh
        </Button>
      </div>
      <LoadState loading={loading} error={error} />
      {value ? (
        <Table
          headings={["Submission", "Type", "Change", "Status", "From", "Sent"]}
          empty="Nothing here."
          rows={value.submissions.map((submission) => ({
            key: submission.id,
            cells: [
              <Link to={`/staff/moderate/submissions/${encodeURIComponent(submission.id)}`} navigate={context.navigate}>
                {describeSubmission(submission, context.reference)}
              </Link>,
              targetLabel(submission.target),
              submission.operation === "create" ? "New" : "Correction",
              <Status status={submission.status}>{humanize(submission.status)}</Status>,
              submission.submitted_by,
              formatDate(submission.submitted_at),
            ],
          }))}
        />
      ) : null}
    </Panel>
  );
}

export function ModerateQueue({ context }: RouteProps) {
  return <ModeratorOnly context={context}>{(token) => <SubmissionQueue context={context} token={token} />}</ModeratorOnly>;
}

/** Proposed values next to the live ones, marking what would change. */
function Comparison({ proposed, current }: { proposed: Record<string, unknown>; current: Record<string, unknown> | null }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th scope="col">Field</th>
            {current ? <th scope="col">Now</th> : null}
            <th scope="col">Proposed</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(proposed).map(([field, value]) => {
            const changed = current !== null && formatValue(current[field]) !== formatValue(value);
            return (
              <tr key={field}>
                <th scope="row">{humanize(field)}</th>
                {current ? <td>{formatValue(current[field])}</td> : null}
                <td>{changed ? <mark>{formatValue(value)}</mark> : formatValue(value)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function SubmissionReview({ context, token, id }: { context: PortalContext; token: string; id: string }) {
  const { value, loading, error, refresh } = useAsync(() => getSubmission(token, id), [token, id]);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { busy, error: actionError, run } = useAction();

  const approve = () =>
    run(async () => {
      setErrors({});
      await approveSubmission(token, id, note.trim() || undefined);
      await Promise.all([refresh(), context.refreshReference()]);
    });
  const reject = () => {
    if (!note.trim()) {
      setErrors({ note: "Say why, so the contributor's work can be fixed." });
      return;
    }
    setErrors({});
    void run(async () => {
      await rejectSubmission(token, id, note.trim());
      await refresh();
    });
  };

  const submission = value?.submission;
  return (
    <Panel>
      <p>
        <Link to="/staff/moderate" navigate={context.navigate}>
          Back to the queue
        </Link>
      </p>
      <LoadState loading={loading && !value} error={error} />
      {value && submission ? (
        <>
          <h2>{describeSubmission(submission, context.reference)}</h2>
          <Details
            items={[
              ["Status", <Status status={submission.status}>{humanize(submission.status)}</Status>],
              ["Change", `${submission.operation === "create" ? "New" : "Correction"}, ${targetLabel(submission.target).toLowerCase()}`],
              ["From", submission.submitted_by],
              ["Sent", formatDate(submission.submitted_at)],
              ["How they know", submission.source],
              ...(submission.reviewed_at
                ? ([
                    ["Reviewed by", `${submission.reviewed_by ?? "—"}, ${formatDate(submission.reviewed_at)}`],
                    ["Review note", submission.review_note || "—"],
                  ] as Array<[string, string]>)
                : []),
            ]}
          />
          <Comparison proposed={submission.payload} current={submission.status === "pending" ? value.current_row : null} />
          {submission.status === "pending" ? (
            <Form errors={errors} onSubmit={() => void approve()}>
              <TextAreaField label="Note" name="note" hint="Needed if you reject." maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} error={errors.note} />
              <div className="actions">
                <Button kind="primary" type="submit" disabled={busy}>
                  Approve
                </Button>
                <Button kind="danger" disabled={busy} onClick={reject}>
                  Reject
                </Button>
              </div>
            </Form>
          ) : null}
          {actionError ? <Banner tone="danger">{actionError}</Banner> : null}
        </>
      ) : null}
    </Panel>
  );
}

export function ModerateSubmission({ context, params }: RouteProps) {
  const id = params.id ?? "";
  return <ModeratorOnly context={context}>{(token) => <SubmissionReview key={id} context={context} token={token} id={id} />}</ModeratorOnly>;
}

function ChangeLog({ token }: { token: string }) {
  const [target, setTarget] = useState<SubmissionTarget | "">("");
  const [draftKey, setDraftKey] = useState("");
  const [rowKey, setRowKey] = useState("");
  const { value, loading, error, refresh } = useAsync(
    () => listChangeLog(token, { target: target || undefined, row_key: rowKey || undefined, limit: LIST_LIMIT }),
    [token, target, rowKey],
  );
  return (
    <Panel>
      <form
        className="filters"
        onSubmit={(event) => {
          event.preventDefault();
          if (draftKey.trim() === rowKey) void refresh();
          else setRowKey(draftKey.trim());
        }}
      >
        <Filter label="Type" value={target} onChange={setTarget} options={TARGETS} text={targetLabel} />
        <TextField
          label="Row ID"
          name="row_key"
          spellCheck={false}
          hint="For a price: provider|origin|destination."
          value={draftKey}
          onChange={(event) => setDraftKey(event.target.value)}
        />
        <Button type="submit" disabled={loading}>
          Search
        </Button>
      </form>
      <LoadState loading={loading} error={error} />
      {value ? (
        <Table
          headings={["Changed", "Type", "Change", "Row ID", "Source", "Reviewer"]}
          empty="No changes found."
          rows={value.changes.map((entry) => ({
            key: entry.id,
            cells: [
              formatDate(entry.changed_at),
              targetLabel(entry.target),
              entry.operation === "create" ? "New" : "Correction",
              entry.row_key,
              entry.source,
              entry.changed_by,
            ],
          }))}
        />
      ) : null}
    </Panel>
  );
}

export function ModerateChangeLog({ context }: RouteProps) {
  return <ModeratorOnly context={context}>{(token) => <ChangeLog token={token} />}</ModeratorOnly>;
}

function BookingList({ context, token }: { context: PortalContext; token: string }) {
  const account = useAsync(() => providerMe(token), [token]);
  const [status, setStatus] = useState<ProviderBookingStatus | "">("");
  const { value, loading, error, refresh } = useAsync(() => providerListBookings(token, { status: status || undefined }), [token, status]);
  return (
    <Panel title={account.value?.account.display_name}>
      <div className="filters">
        <Filter label="Status" value={status} onChange={setStatus} options={BOOKING_STATUSES} text={humanize} />
        <Button onClick={() => void refresh()} disabled={loading}>
          Refresh
        </Button>
      </div>
      <LoadState loading={loading} error={error} />
      {value ? (
        <Table
          headings={["Booking", "Status", "Received", "Answer by"]}
          empty="No bookings here."
          rows={value.bookings.map((booking) => ({
            key: booking.id,
            cells: [
              <Link to={`/staff/provider/bookings/${encodeURIComponent(booking.id)}`} navigate={context.navigate}>
                {booking.tracking_id}
              </Link>,
              <Status status={booking.status}>{humanize(booking.status)}</Status>,
              formatDate(booking.created_at),
              formatDate(booking.expires_at),
            ],
          }))}
        />
      ) : null}
    </Panel>
  );
}

export function ProviderBookings({ context }: RouteProps) {
  return <ProviderOnly context={context}>{(token) => <BookingList context={context} token={token} />}</ProviderOnly>;
}

function OwnRateForm({ context, token }: { context: PortalContext; token: string }) {
  const { value: me, loading, error } = useAsync(() => providerMe(token), [token]);
  const [route, setRoute] = useState({ origin_zone_id: "", destination_zone_id: "" });
  const [price, setPrice] = useState(EMPTY_PRICE);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [sent, setSent] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const { busy, error: sendError, run } = useAction();
  const { reference, referenceError } = context;

  if (!me || !reference) return <LoadState loading={loading || !reference} error={error ?? referenceError} />;
  const zones = zonesByUse(reference);

  const rate = { ...price, ...route, provider_id: me.account.provider_id };
  const submit = () => {
    const found = validateRateForm(rate);
    setErrors(found);
    setSent(false);
    if (Object.keys(found).length > 0) return;
    void run(async () => {
      await providerCreateSubmission(token, rateDraft(rate, reference.rates));
      setSent(true);
      setFormKey((key) => key + 1);
      setRoute({ origin_zone_id: "", destination_zone_id: "" });
      setPrice(EMPTY_PRICE);
    });
  };

  return (
    <Panel title={providerName(reference, me.account.provider_id)}>
      {/* A new key clears every choice after a price is sent. */}
      <Form key={formKey} errors={errors} onSubmit={submit}>
        <PlaceField label="Where does the parcel start?" name="origin" zones={zones} value={route.origin_zone_id} onChange={(id) => setRoute({ ...route, origin_zone_id: id })} error={errors.origin_zone_id} />
        <PlaceField label="Where does it go?" name="destination" zones={zones} exclude={route.origin_zone_id} value={route.destination_zone_id} onChange={(id) => setRoute({ ...route, destination_zone_id: id })} error={errors.destination_zone_id} />
        <CurrentPrice rate={findRate(reference.rates, rate)} />
        <PriceFields values={price} onChange={setPrice} errors={errors} />
        {sendError ? <Banner tone="danger">{sendError}</Banner> : null}
        {sent ? <Banner>Sent for review.</Banner> : null}
        <div className="actions">
          <Button kind="primary" type="submit" disabled={busy}>
            {busy ? "Sending…" : "Send for review"}
          </Button>
        </div>
      </Form>
    </Panel>
  );
}

export function ProviderRateSubmission({ context }: RouteProps) {
  return <ProviderOnly context={context}>{(token) => <OwnRateForm context={context} token={token} />}</ProviderOnly>;
}

function AnswerForm({ token, id, onDone }: { token: string; id: string; onDone: () => Promise<void> }) {
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { busy, error, run } = useAction();
  return (
    <Form
      errors={errors}
      onSubmit={() =>
        void run(async () => {
          setErrors({});
          await providerAcceptBooking(token, id);
          await onDone();
        })
      }
    >
      <TextAreaField label="Reason, if you reject it" name="note" maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} error={errors.note} />
      {error ? <Banner tone="danger">{error}</Banner> : null}
      <div className="actions">
        <Button kind="primary" type="submit" disabled={busy}>
          Accept booking
        </Button>
        <Button
          kind="danger"
          disabled={busy}
          onClick={() => {
            if (!note.trim()) {
              setErrors({ note: "Say why you can't take it." });
              return;
            }
            setErrors({});
            void run(async () => {
              await providerRejectBooking(token, id, note.trim());
              await onDone();
            });
          }}
        >
          Reject booking
        </Button>
      </div>
    </Form>
  );
}

function TrackingForm({ token, detail, onDone }: { token: string; detail: BookingDetail; onDone: () => Promise<void> }) {
  const options = PHYSICAL_TRACKING_STATUSES.filter((status) => canAdvanceTrackingStatus(detail.delivery.status, status));
  const [choice, setChoice] = useState<PhysicalTrackingStatus | null>(null);
  const [note, setNote] = useState("");
  const { busy, error, run } = useAction();
  const status = choice && options.includes(choice) ? choice : options[0];
  if (!status) return null;
  return (
    <Form
      errors={{}}
      onSubmit={() =>
        void run(async () => {
          await providerAppendTrackingEvent(token, detail.booking.id, { status, note: note.trim() || undefined });
          setChoice(null);
          setNote("");
          await onDone();
        })
      }
    >
      <ChoiceField
        label="Where is the parcel now?"
        name="status"
        options={options.map((option) => ({ value: option, label: humanize(option) }))}
        value={status}
        onChange={(option) => setChoice(option as PhysicalTrackingStatus)}
      />
      <TextAreaField label="Note (optional)" name="note" hint="Shown to anyone tracking the parcel." maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
      {error ? <Banner tone="danger">{error}</Banner> : null}
      <div className="actions">
        <Button kind="primary" type="submit" disabled={busy}>
          Update tracking
        </Button>
      </div>
    </Form>
  );
}

function Booking({ context, token, id }: { context: PortalContext; token: string; id: string }) {
  const { value, loading, error, refresh } = useAsync(() => providerGetBooking(token, id), [token, id]);
  const handoff = value?.delivery.shop_handoff_url ?? null;
  const link = safeLink(handoff);
  return (
    <Panel>
      <p>
        <Link to="/staff/provider" navigate={context.navigate}>
          Back to bookings
        </Link>
      </p>
      <LoadState loading={loading && !value} error={error} />
      {value ? (
        <>
          <Details
            items={[
              ["Booking", <Status status={value.booking.status}>{humanize(value.booking.status)}</Status>],
              ["Delivery", <Status status={value.delivery.status}>{humanize(value.delivery.status)}</Status>],
              ["From", zoneName(context.reference, value.quote.origin_zone_id)],
              ["To", zoneName(context.reference, value.quote.destination_zone_id)],
              ["Price", `KES ${value.quote.estimated_cost_kes}`],
              ["Time", value.quote.estimated_time],
              ["Shop order", value.delivery.shop_order_ref ?? "—"],
              [
                "Shop's delivery page",
                link ? (
                  <a href={link} target="_blank" rel="noopener noreferrer">
                    {link}
                  </a>
                ) : (
                  (handoff ?? "—")
                ),
              ],
              ["Tracking ID", value.booking.tracking_id],
              value.booking.responded_at
                ? ["Answered", formatDate(value.booking.responded_at)]
                : ["Answer by", formatDate(value.booking.expires_at)],
              ...(value.booking.response_note ? ([["Your note", value.booking.response_note]] as Array<[string, string]>) : []),
            ]}
          />
          {value.booking.status === "pending" ? <AnswerForm token={token} id={id} onDone={refresh} /> : null}
          {value.booking.status === "accepted" ? <TrackingForm token={token} detail={value} onDone={refresh} /> : null}
        </>
      ) : null}
    </Panel>
  );
}

export function ProviderBookingDetail({ context, params }: RouteProps) {
  const id = params.id ?? "";
  return <ProviderOnly context={context}>{(token) => <Booking key={id} context={context} token={token} id={id} />}</ProviderOnly>;
}
