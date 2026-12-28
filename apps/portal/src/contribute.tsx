import { Fragment, useEffect, useRef, useState } from "react";
import type * as React from "react";
import type { ListedNames, ListedPrice, SubmissionCreateRequest, TransporterDetails } from "@itafika/core";

import { createSubmission, getListedPrices, getPlace, getTransporter } from "./api.js";
import type { Option } from "./choices.js";
import { priceText, providerName, routeText, zoneName } from "./format.js";
import { EMPTY_ZONE, PlaceDetailFields, PlaceField } from "./places.js";
import { GENERAL_SOURCES, PRICE_SOURCES, joinSource, monthOptions, sourceFollowUp, splitSource } from "./source.js";
import {
  carriesOf,
  changedDetails,
  changedLimits,
  findMode,
  findProvider,
  findZone,
  modeDraft,
  providerDraft,
  providerUpdateDraft,
  rateDraft,
  replacedPrice,
  zoneDraft,
  zoneUpdateDraft,
} from "./submissions.js";
import type { Carries } from "./submissions.js";
import { sentRows } from "./summary.js";
import { Ticket } from "./ticket.js";
import type { TicketProps } from "./ticket.js";
import type { ModeRow, PortalContext, RouteProps, Sent, ZoneRow } from "./types.js";
import { Banner, Button, ChoiceField, ChoiceOrTextField, Form, Link, NEW, Panel, TextAreaField, TextField, useAction, useAsync } from "./ui.js";
import { NO_LIMIT, buildZoneId, newZoneNumber, slugId, validateNewProvider, validateNewZone, validatePlaceDetails, validateRateForm } from "./validation.js";
import type { NewZoneValues, PlaceDetailValues, RateFormValues } from "./validation.js";

type Errors = Record<string, string | undefined>;
type SendItem = { label: string; request: Omit<SubmissionCreateRequest, "submitted_by"> };

const AGAIN = {
  price: { label: "Add another price", path: "/contribute/rate" },
  place: { label: "Add another place", path: "/contribute/zone" },
  transporter: { label: "Add another transporter", path: "/contribute/provider" },
  mode: { label: "Add another transport type", path: "/contribute/mode" },
};

const NAME_ERROR = "Enter your name.";
const SOURCE_ERROR = "Tell us how you know this.";

/**
 * Sends each item in order and stops at the first failure, because later items can
 * depend on earlier ones. Trying again skips what was already sent.
 */
function useSend(context: PortalContext) {
  const sent = useRef(new Set<string>());
  const { busy, error, run } = useAction();

  const send = (items: SendItem[], done: Sent) =>
    run(async () => {
      for (const { label, request } of items) {
        const input = { ...request, submitted_by: context.contributorName.trim() };
        const key = JSON.stringify(input);
        if (sent.current.has(key)) continue;
        try {
          await createSubmission(input);
        } catch (caught) {
          throw new Error(`${label} was not sent. ${caught instanceof Error ? caught.message : ""}`.trim());
        }
        sent.current.add(key);
      }
      context.setSent(done);
      context.navigate("/contribute/success");
    });

  return { busy, error, send };
}

/** Shows `children` once the names are there: the forms need them to offer choices and spot duplicates. */
function WithNames({ context, children }: { context: PortalContext; children: (names: ListedNames) => React.ReactNode }) {
  if (context.names) return children(context.names);
  if (!context.namesError) return <Banner>Loading delivery data…</Banner>;
  return (
    <div className="stack">
      <Banner tone="danger">{context.namesError}</Banner>
      <div className="actions">
        <Button onClick={() => void context.refreshNames()}>Try again</Button>
      </div>
    </div>
  );
}

function NameField({ context, error }: { context: PortalContext; error?: string }) {
  return (
    <TextField
      label="Your name"
      name="name"
      autoComplete="name"
      maxLength={120}
      hint="Reviewers see this. No phone or email needed."
      value={context.contributorName}
      onChange={(event) => context.setContributorName(event.target.value)}
      error={error}
    />
  );
}

/** Shown next to every send button. */
function TermsNote() {
  return (
    <p className="muted">
      Itafika can use and share what you send, but not your name.{" "}
      <a href="https://github.com/Thelastpoet/itafika/blob/main/DATA-TERMS.md">Data terms</a>
    </p>
  );
}

function SourceField({
  value,
  onChange,
  error,
  choices,
}: {
  value: string;
  onChange: (value: string) => void;
  error?: string;
  choices: readonly string[];
}) {
  const { choice, detail } = splitSource(value, choices);
  const followUp = sourceFollowUp(choice);
  const setDetail = (text: string) => onChange(joinSource(choice, text));
  return (
    <>
      <ChoiceOrTextField
        label="How do you know this?"
        name="source"
        options={choices.map((option) => ({ value: option, label: option }))}
        other={{ label: "Tell us how you know", maxLength: 500 }}
        value={choice || value}
        onChange={onChange}
        error={error}
      />
      {followUp === "month" ? (
        <ChoiceField label="When was that? (optional)" name="source_month" options={monthOptions(new Date())} value={detail} onChange={setDetail} />
      ) : null}
      {followUp === "link" ? (
        <TextField label="Link to the page (optional)" name="source_link" inputMode="url" maxLength={400} value={detail} onChange={(event) => setDetail(event.target.value)} />
      ) : null}
    </>
  );
}

function ModeFields({
  modes,
  choice,
  onChoice,
  newLabel,
  onNewLabel,
  errors,
}: {
  modes: ModeRow[];
  choice: string;
  onChoice: (value: string) => void;
  newLabel: string;
  onNewLabel: (value: string) => void;
  errors: Errors;
}) {
  return (
    <>
      <ChoiceField
        label="How do they move parcels?"
        name="mode"
        options={[...modes.map((mode) => ({ value: mode.id, label: mode.label })), { value: NEW, label: "Other", always: true }]}
        value={choice}
        onChange={onChoice}
        error={errors.type}
      />
      {choice === NEW ? (
        <TextField label="New transport type" name="mode_label" value={newLabel} onChange={(event) => onNewLabel(event.target.value)} error={errors.mode_label} />
      ) : null}
    </>
  );
}

function zoneErrors(values: NewZoneValues, zones: readonly ZoneRow[]): Errors {
  const errors: Errors = validateNewZone(values);
  if (!errors.town && !buildZoneId(values.town, values.type, "00")) errors.town = "Use a town name with letters.";
  if (!errors.name && findZone(zones, values.name, values.town)) errors.name = "This place is already listed.";
  return errors;
}

function providerErrors(name: string, type: string, modeLabel: string, names: ListedNames): Errors {
  const errors: Errors = validateNewProvider({ name, type });
  if (!errors.name && !slugId(name)) errors.name = "Use a name with letters.";
  if (!errors.name && findProvider(names.providers, name)) errors.name = "This transporter is already listed.";
  if (type === NEW) {
    if (!slugId(modeLabel)) errors.mode_label = "Enter the transport type.";
    else if (findMode(names.modes, modeLabel)) errors.mode_label = "This transport type is already listed. Choose it above.";
  }
  return errors;
}

function providerItems(name: string, type: string, modeLabel: string, source: string, limits?: Record<string, string | null>): SendItem[] {
  const provider = { label: `Transporter: ${name.trim()}`, request: providerDraft(name, type === NEW ? slugId(modeLabel) : type, source, limits) };
  if (type !== NEW) return [provider];
  return [{ label: `Transport type: ${modeLabel.trim()}`, request: modeDraft(modeLabel, "", source) }, provider];
}

const hasErrors = (errors: Errors) => Object.values(errors).some(Boolean);

const DROP_OFF_OPTIONS: Option[] = [
  { value: "office_drop_off", label: "You take it to them" },
  { value: "shop_pickup", label: "They come for it" },
];

const COLLECTION_OPTIONS: Option[] = [
  { value: "office_pickup", label: "Collects it" },
  { value: "door_delivery", label: "Delivered to their door" },
];

const TIME_OPTIONS: Option[] = ["Under 1 hour", "1 to 3 hours", "4 to 8 hours", "Same day", "Next day", "2 to 3 days"].map((time) => ({
  value: time,
  label: time,
}));

const WEIGHT_OPTIONS: Option[] = [
  { value: "", label: "Not sure" },
  ...["5", "10", "20", "50"].map((kg) => ({ value: kg, label: `${kg} kg` })),
];

export type PriceValues = Omit<RateFormValues, "provider_id" | "origin_zone_id" | "destination_zone_id">;

const EMPTY_PRICE: PriceValues = {
  base_cost_kes: "",
  cost_per_kg_kes: "0",
  est_time: "",
  max_weight_kg: "",
  drop_off_type: "office_drop_off",
  collection_type: "office_pickup",
  source: "",
};

/** On a route with prices, "not sure" would not say which one to change, so the listed weights are offered. */
function weightOptions(listed: readonly ListedPrice[]): Option[] {
  if (listed.length === 0) return WEIGHT_OPTIONS;
  const limits = listed.flatMap(({ max_weight_kg: kg }) => (kg === null ? [] : [{ value: String(kg), label: `${kg} kg` }]));
  return [...limits, { value: NO_LIMIT, label: limits.length > 0 ? "Heavier than these" : "No limit" }];
}

const pricesFor = (listed: readonly ListedPrice[], collectionType: string) => listed.filter((price) => price.collection_type === collectionType);

/** Starts with the lightest weight we list, so most people only correct the price. */
function firstWeight(listed: readonly ListedPrice[]): string {
  return listed[0] ? String(listed[0].max_weight_kg ?? NO_LIMIT) : "";
}

function PriceFields({
  values,
  onChange,
  errors,
  listed,
}: {
  values: PriceValues;
  onChange: (values: PriceValues) => void;
  errors: Errors;
  listed: readonly ListedPrice[];
}) {
  const set = (change: Partial<PriceValues>) => onChange({ ...values, ...change });
  const perKg = values.cost_per_kg_kes !== "0";
  // Office and door prices are listed apart (ADR 0041), so this comes before the weight.
  const alike = pricesFor(listed, values.collection_type);
  return (
    <>
      <ChoiceField
        label="How does the customer get the parcel?"
        name="collection_type"
        options={COLLECTION_OPTIONS}
        value={values.collection_type}
        onChange={(collection_type) =>
          set({ collection_type, ...(listed.length > 0 && { max_weight_kg: firstWeight(pricesFor(listed, collection_type)) }) })
        }
        error={errors.collection_type}
      />
      <ChoiceOrTextField
        key={values.collection_type}
        label="What is the heaviest parcel at this price?"
        name="max_weight_kg"
        options={weightOptions(alike)}
        other={{ label: "Heaviest parcel (kg)", inputMode: "decimal" }}
        value={values.max_weight_kg}
        onChange={(max_weight_kg) => set({ max_weight_kg })}
        error={errors.max_weight_kg}
      />
      <CurrentPrice listed={alike} values={values} />
      <TextField
        label="Price (KES)"
        name="base_cost_kes"
        className="input input-price"
        inputMode="numeric"
        hint={perKg ? "Before the extra for each kg." : undefined}
        value={values.base_cost_kes}
        onChange={(event) => set({ base_cost_kes: event.target.value })}
        error={errors.base_cost_kes}
      />
      <ChoiceField
        label="Does a heavier parcel cost more?"
        name="per_kg"
        options={[
          { value: "no", label: "No" },
          { value: "yes", label: "Yes, for each kg" },
        ]}
        value={perKg ? "yes" : "no"}
        onChange={(choice) => set({ cost_per_kg_kes: choice === "yes" ? "" : "0" })}
      />
      {perKg ? (
        <TextField
          label="Extra for each kg (KES)"
          name="cost_per_kg_kes"
          inputMode="numeric"
          value={values.cost_per_kg_kes}
          onChange={(event) => set({ cost_per_kg_kes: event.target.value })}
          error={errors.cost_per_kg_kes}
        />
      ) : null}
      <ChoiceOrTextField
        label="How long does it take?"
        name="est_time"
        options={TIME_OPTIONS}
        other={{ label: "Time it takes", hint: "For example: 90 minutes, or every Friday.", maxLength: 120 }}
        value={values.est_time}
        onChange={(est_time) => set({ est_time })}
        error={errors.est_time}
      />
      <ChoiceField
        label="How do they get the parcel from the sender?"
        name="drop_off_type"
        options={DROP_OFF_OPTIONS}
        value={values.drop_off_type}
        onChange={(drop_off_type) => set({ drop_off_type })}
        error={errors.drop_off_type}
      />
      <SourceField choices={PRICE_SOURCES} value={values.source} onChange={(source) => set({ source })} error={errors.source} />
    </>
  );
}

function CurrentPrice({ listed, values }: { listed: readonly ListedPrice[]; values: PriceValues }) {
  if (listed.length === 0 || !values.max_weight_kg) return null;
  const price = replacedPrice(values, listed);
  return (
    <Banner>
      {price
        ? `Listed now at ${priceText(price.base_cost_kes, price.cost_per_kg_kes)}. What you send will replace it once approved.`
        : "We have no price for this weight yet."}
    </Banner>
  );
}

/** One listed price, to show what they look like. */
function ExamplePrice({ example }: { example: NonNullable<ListedNames["example"]> }) {
  const website = /https?:\/\/(?:www\.)?([^/\s]+)/.exec(example.source)?.[1];
  return (
    <Ticket
      transporter={example.transporter}
      route={routeText(example.from, example.to)}
      rows={[
        ["Price", priceText(example.base_cost_kes, example.cost_per_kg_kes)],
        ["Time", example.est_time],
        ["How we know", website ?? example.source, true],
      ]}
    />
  );
}

export function ContributeHome({ context }: RouteProps) {
  const { navigate } = context;
  return (
    <>
      <div className="intro stack">
        <p>Sent a parcel? Tell us what you paid.</p>
        <div className="actions">
          <Link className="button button-primary" to="/contribute/rate" navigate={navigate}>
            Add a price
          </Link>
        </div>
        <p>
          You can also add <Link to="/contribute/zone" navigate={navigate}>a place</Link>,{" "}
          <Link to="/contribute/provider" navigate={navigate}>a transporter</Link> or{" "}
          <Link to="/contribute/mode" navigate={navigate}>a transport type</Link>. You don't need an account.
        </p>
      </div>
      {context.names?.example ? <ExamplePrice example={context.names.example} /> : null}
    </>
  );
}

const STEPS = ["Transporter", "Route", "Price", "Review"] as const;

function RateWizard({ context, names }: { context: PortalContext; names: ListedNames }) {
  const [step, setStep] = useState(0);
  const [provider, setProvider] = useState("");
  const [newProvider, setNewProvider] = useState({ name: "", type: "", modeLabel: "" });
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [newOrigin, setNewOrigin] = useState(EMPTY_ZONE);
  const [newDestination, setNewDestination] = useState(EMPTY_ZONE);
  // Kept while the form is open, so trying again after a failure sends the same ids.
  const [originNumber] = useState(newZoneNumber);
  const [destinationNumber] = useState(newZoneNumber);
  const [price, setPrice] = useState(EMPTY_PRICE);
  const [errors, setErrors] = useState<Errors>({});
  const [listed, setListed] = useState<ListedPrice[]>([]);
  // The route those prices are for, so going back and forth keeps the weight that was chosen.
  const [listedRoute, setListedRoute] = useState("");
  const lookup = useAction();
  const { busy, error, send } = useSend(context);

  const heading = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  useEffect(() => {
    if (!firstRender.current) {
      heading.current?.focus({ preventScroll: true });
      // The last step opens with the ticket, which sits above the heading.
      window.scrollTo(0, 0);
    }
    firstRender.current = false;
  }, [step]);

  const originId = origin === NEW ? buildZoneId(newOrigin.town, newOrigin.type, originNumber) : origin;
  const destinationId = destination === NEW ? buildZoneId(newDestination.town, newDestination.type, destinationNumber) : destination;
  const rate: RateFormValues = {
    ...price,
    provider_id: provider === NEW ? slugId(newProvider.name) : provider,
    origin_zone_id: originId,
    destination_zone_id: destinationId,
  };
  const transporter = provider === NEW ? newProvider.name.trim() : providerName(names, provider);
  const from = origin === NEW ? `${newOrigin.name.trim()}, ${newOrigin.town.trim()}` : zoneName(names, origin);
  const to = destination === NEW ? `${newDestination.name.trim()}, ${newDestination.town.trim()}` : zoneName(names, destination);

  const place = (choice: string, added: NewZoneValues) =>
    choice === NEW ? added : (names.zones.find((zone) => zone.id === choice) ?? { name: "", town: "" });
  const start = place(origin, newOrigin);
  const end = place(destination, newDestination);
  const added = [provider === NEW && transporter, origin === NEW && from, destination === NEW && to].filter(Boolean);

  const ticket: TicketProps = {
    transporter: transporter || "Who carries it?",
    route: routeText(start, end),
    places: start.name && end.name && start.town !== end.town ? `${start.name} to ${end.name}` : undefined,
    rows: [
      ["Price", price.base_cost_kes ? priceText(Number(price.base_cost_kes) || 0, Number(price.cost_per_kg_kes) || 0) : "…"],
      ["Time", price.est_time || "…"],
      ["Weight", Number(price.max_weight_kg) ? `Up to ${price.max_weight_kg} kg` : "Any"],
      ["Sender", price.drop_off_type === "shop_pickup" ? "They come for it" : "Takes it to them"],
      ["Customer", price.collection_type === "door_delivery" ? "Delivered to their door" : "Collects it"],
      ["How you know", price.source || "…", true],
    ],
  };

  const prefixed = (prefix: string, found: Errors): Errors =>
    Object.fromEntries(Object.entries(found).map(([key, value]) => [`${prefix}.${key}`, value]));
  const unprefixed = (prefix: string): Errors =>
    Object.fromEntries(
      Object.entries(errors)
        .filter(([key]) => key.startsWith(`${prefix}.`))
        .map(([key, value]) => [key.slice(prefix.length + 1), value]),
    );

  const validate = (): Errors => {
    const rateErrors = validateRateForm(rate);
    switch (step) {
      case 0:
        if (provider === NEW) return prefixed("provider", providerErrors(newProvider.name, newProvider.type, newProvider.modeLabel, names));
        return { provider: rateErrors.provider_id };
      case 1:
        return {
          ...(origin === NEW ? prefixed("origin", zoneErrors(newOrigin, names.zones)) : { origin: rateErrors.origin_zone_id }),
          ...(destination === NEW
            ? prefixed("destination", zoneErrors(newDestination, names.zones))
            : { destination: rateErrors.destination_zone_id }),
        };
      case 2: {
        const { provider_id, origin_zone_id, destination_zone_id, ...priceErrors } = rateErrors;
        // On a listed route the weight says which price is replaced, so it can't be left out.
        if (pricesFor(listed, price.collection_type).length > 0 && !price.max_weight_kg.trim()) return { ...priceErrors, max_weight_kg: "Enter the weight." };
        return priceErrors;
      }
      default:
        return { name: context.contributorName.trim() ? undefined : NAME_ERROR };
    }
  };

  const submit = () => {
    const found = validate();
    setErrors(found);
    if (hasErrors(found)) return;
    if (step === 1) {
      const isNew = [provider, origin, destination].includes(NEW);
      void lookup.run(async () => {
        const route = [provider, origin, destination].join("|");
        const prices = isNew ? [] : await getListedPrices(provider, origin, destination);
        setListed(prices);
        if (route !== listedRoute) {
          setListedRoute(route);
          setPrice({ ...price, max_weight_kg: firstWeight(pricesFor(prices, price.collection_type)) });
        }
        setStep(2);
      });
      return;
    }
    if (step < STEPS.length - 1) {
      setStep(step + 1);
      return;
    }
    const items = [
      ...(provider === NEW ? providerItems(newProvider.name, newProvider.type, newProvider.modeLabel, price.source) : []),
      ...(origin === NEW ? [{ label: `Place: ${from}`, request: zoneDraft(originId, newOrigin, price.source) }] : []),
      ...(destination === NEW ? [{ label: `Place: ${to}`, request: zoneDraft(destinationId, newDestination, price.source) }] : []),
      { label: `Price: ${transporter}, ${from} to ${to}`, request: rateDraft(rate, listed) },
    ];
    void send(items, { ticket, again: AGAIN.price });
  };

  return (
    <>
      <Ticket
        {...ticket}
        hidden={step < STEPS.length - 1}
      />
      <Panel>
        <h2 ref={heading} tabIndex={-1}>
          {STEPS[step]} <span className="muted">(step {step + 1} of {STEPS.length})</span>
        </h2>
        <Form errors={errors} onSubmit={submit}>
          {step === 0 ? (
            <>
              <ChoiceField
                label="Who carries the parcel?"
                name="provider"
                searchFor="transporters"
                options={[
                  ...names.providers.map((row) => ({
                    value: row.id,
                    label: row.name,
                    note: names.modes.find((mode) => mode.id === row.type)?.label,
                  })),
                  { value: NEW, label: "Someone not listed", always: true },
                ]}
                value={provider}
                onChange={setProvider}
                error={errors.provider}
              />
              {provider === NEW ? (
                <>
                  <TextField
                    label="Name of the rider group, SACCO or company"
                    name="provider_name"
                    value={newProvider.name}
                    onChange={(event) => setNewProvider({ ...newProvider, name: event.target.value })}
                    error={errors["provider.name"]}
                  />
                  <ModeFields
                    modes={names.modes}
                    choice={newProvider.type}
                    onChoice={(type) => setNewProvider({ ...newProvider, type })}
                    newLabel={newProvider.modeLabel}
                    onNewLabel={(modeLabel) => setNewProvider({ ...newProvider, modeLabel })}
                    errors={unprefixed("provider")}
                  />
                </>
              ) : null}
            </>
          ) : null}

          {step === 1 ? (
            <>
              <PlaceField
                label="Where does the parcel start?"
                name="origin"
                zones={names.zones}
                value={origin}
                onChange={setOrigin}
                error={errors.origin}
                added={{ values: newOrigin, onChange: setNewOrigin, errors: unprefixed("origin") }}
              />
              <PlaceField
                label="Where does it go?"
                name="destination"
                zones={names.zones}
                exclude={origin}
                value={destination}
                onChange={setDestination}
                error={errors.destination}
                added={{ values: newDestination, onChange: setNewDestination, errors: unprefixed("destination") }}
              />
            </>
          ) : null}

          {step === 2 ? (
            <PriceFields values={price} onChange={setPrice} errors={errors} listed={listed} />
          ) : null}

          {step === 3 ? (
            <>
              <p>
                Check the ticket, then send it.
                {added.length > 0 ? ` We'll add these too: ${added.join("; ")}.` : ""}
              </p>
              <NameField context={context} error={errors.name} />
              <TermsNote />
              {error ? <Banner tone="danger">{error}</Banner> : null}
            </>
          ) : null}

          {step === 1 && lookup.error ? <Banner tone="danger">{lookup.error}</Banner> : null}
          <div className="actions">
            {step > 0 ? (
              <Button
                disabled={busy || lookup.busy}
                onClick={() => {
                  setErrors({});
                  setStep(step - 1);
                }}
              >
                Back
              </Button>
            ) : null}
            {step < STEPS.length - 1 ? (
              <Button key="next" kind="primary" type="submit" disabled={lookup.busy}>
                Next
              </Button>
            ) : (
              <Button key="send" kind="primary" type="submit" disabled={busy}>
                {busy ? "Sending…" : "Send for review"}
              </Button>
            )}
          </div>
        </Form>
      </Panel>
    </>
  );
}

export function ContributeRate({ context }: RouteProps) {
  return <WithNames context={context}>{(names) => <RateWizard context={context} names={names} />}</WithNames>;
}

/** Shared end of the short forms: who sent it, how they know, and the send button. */
function SendFields({
  context,
  source,
  onSource,
  errors,
  busy,
  error,
}: {
  context: PortalContext;
  source: string;
  onSource: (value: string) => void;
  errors: Errors;
  busy: boolean;
  error: string | null;
}) {
  return (
    <>
      <SourceField choices={GENERAL_SOURCES} value={source} onChange={onSource} error={errors.source} />
      <NameField context={context} error={errors.submitted_by} />
      <TermsNote />
      {error ? <Banner tone="danger">{error}</Banner> : null}
      <div className="actions">
        <Button kind="primary" type="submit" disabled={busy}>
          {busy ? "Sending…" : "Send for review"}
        </Button>
      </div>
    </>
  );
}

function sendErrors(context: PortalContext, source: string): Errors {
  return {
    source: source.trim() ? undefined : SOURCE_ERROR,
    submitted_by: context.contributorName.trim() ? undefined : NAME_ERROR,
  };
}

const NOTHING_CHANGED = "Change something here first, then send it.";

function ZoneForm({ context, names }: { context: PortalContext; names: ListedNames }) {
  const [place, setPlace] = useState("");
  const [values, setValues] = useState(EMPTY_ZONE);
  const [edits, setEdits] = useState<Partial<PlaceDetailValues>>({});
  const [number] = useState(newZoneNumber);
  const [source, setSource] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const { busy, error, send } = useSend(context);

  const zone = names.zones.find(({ id }) => id === place);
  const listed = useAsync(async () => (zone ? ((await getPlace(zone.id, zone.town)) ?? {}) : {}) as Partial<PlaceDetailValues>, [place]);
  const current = listed.value ?? {};
  const details = { phone: "", hours: "", directions: "", ...current, ...edits };
  const shown: PlaceDetailValues = { phone: details.phone, hours: details.hours, directions: details.directions };

  const submit = () => {
    const changes = changedDetails(shown, current);
    const found: Errors = { ...(zone ? {} : zoneErrors(values, names.zones)), ...validatePlaceDetails(shown), ...sendErrors(context, source) };
    if (zone && !found.phone && Object.keys(changes).length === 0) found.phone = NOTHING_CHANGED;
    setErrors(found);
    if (hasErrors(found)) return;
    const { name, town } = zone ?? { name: values.name.trim(), town: values.town.trim() };
    const id = buildZoneId(values.town, values.type, number);
    void send([{ label: `Place: ${name}`, request: zone ? zoneUpdateDraft(zone, changes, source) : zoneDraft(id, values, source, changes) }], {
      // Many offices already have the town in their name.
      ticket: { transporter: name.includes(town) ? undefined : town, route: name, rows: sentRows(changes, source) },
      again: AGAIN.place,
    });
  };

  return (
    <Panel>
      <Form errors={errors} onSubmit={submit}>
        <PlaceField
          label="Which town is it in?"
          name="place"
          // A town's page on the website links here with its name.
          startTown={new URLSearchParams(window.location.search).get("town") ?? ""}
          zones={names.zones}
          value={place}
          onChange={(choice) => {
            setPlace(choice);
            setEdits({});
            setErrors({});
          }}
          added={{ values, onChange: setValues, errors }}
        />
        {place === "" ? null : listed.error ? (
          <Banner tone="danger">{listed.error}</Banner>
        ) : listed.loading ? (
          <Banner>Loading…</Banner>
        ) : (
          <>
            <PlaceDetailFields values={shown} onChange={setEdits} errors={errors} />
            <SendFields context={context} source={source} onSource={setSource} errors={errors} busy={busy} error={error} />
          </>
        )}
      </Form>
    </Panel>
  );
}

export function ContributeZone({ context }: RouteProps) {
  return <WithNames context={context}>{(names) => <ZoneForm context={context} names={names} />}</WithNames>;
}

/** The kinds of parcel transporters most often refuse. */
const PARCEL_TYPES = ["electronics", "liquids", "perishables", "fragile", "documents"];

const CARRIES_OPTIONS: Option[] = [
  { value: "accepted", label: "They take it" },
  { value: "accepted_with_conditions", label: "They take it with conditions" },
  { value: "not_accepted", label: "They refuse it" },
  { value: "", label: "Not sure" },
];

function ProviderForm({ context, names }: { context: PortalContext; names: ListedNames }) {
  const [choice, setChoice] = useState("");
  const [values, setValues] = useState({ name: "", type: "", modeLabel: "" });
  const [edits, setEdits] = useState<{ carries: Carries; maxSize?: string }>({ carries: {} });
  const [source, setSource] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const { busy, error, send } = useSend(context);

  const provider = names.providers.find(({ id }) => id === choice);
  const listed = useAsync(async () => (provider ? await getTransporter(provider.id) : {}), [choice]);
  const current: Partial<TransporterDetails> = listed.value ?? {};
  const carries: Carries = { ...carriesOf(current), ...edits.carries };
  const maxSize = edits.maxSize ?? current.max_size ?? "";

  const submit = () => {
    const limits = changedLimits(carries, maxSize, current);
    const found: Errors = {
      ...(provider ? {} : providerErrors(values.name, values.type, values.modeLabel, names)),
      ...sendErrors(context, source),
    };
    if (provider && Object.keys(limits).length === 0) found.max_size = NOTHING_CHANGED;
    for (const [type, { answer, condition }] of Object.entries(carries)) {
      if (answer === "accepted_with_conditions" && !condition?.trim()) found[`${type}_condition`] = "Say what the sender must do.";
    }
    setErrors(found);
    if (hasErrors(found)) return;
    void send(
      provider
        ? [{ label: `Transporter: ${provider.name}`, request: providerUpdateDraft(provider, limits, source) }]
        : providerItems(values.name, values.type, values.modeLabel, source, limits),
      { ticket: { route: provider?.name ?? values.name.trim(), rows: sentRows(limits, source) }, again: AGAIN.transporter },
    );
  };

  return (
    <Panel>
      <Form errors={errors} onSubmit={submit}>
        <ChoiceField
          label="Which transporter?"
          name="provider"
          searchFor="transporters"
          options={[...names.providers.map(({ id, name }) => ({ value: id, label: name })), { value: NEW, label: "Someone not listed", always: true }]}
          value={choice}
          onChange={(next) => {
            setChoice(next);
            setEdits({ carries: {} });
            setErrors({});
          }}
        />
        {choice === NEW ? (
          <>
            <TextField label="Name of the rider group, SACCO or company" name="provider_name" value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} error={errors.name} />
            <ModeFields
              modes={names.modes}
              choice={values.type}
              onChoice={(type) => setValues({ ...values, type })}
              newLabel={values.modeLabel}
              onNewLabel={(modeLabel) => setValues({ ...values, modeLabel })}
              errors={errors}
            />
          </>
        ) : null}
        {choice === "" ? null : listed.error ? (
          <Banner tone="danger">{listed.error}</Banner>
        ) : listed.loading ? (
          <Banner>Loading…</Banner>
        ) : (
          <>
            {PARCEL_TYPES.map((type) => {
              const label = type[0]!.toUpperCase() + type.slice(1);
              const said = carries[type] ?? { answer: "" };
              const say = (change: Partial<Carries[string]>) => setEdits({ ...edits, carries: { ...edits.carries, [type]: { ...said, ...change } } });
              return (
                <Fragment key={type}>
                  <ChoiceField label={label} name={type} options={CARRIES_OPTIONS} value={said.answer} onChange={(answer) => say({ answer: answer as Carries[string]["answer"] })} />
                  {said.answer === "accepted_with_conditions" ? (
                    <TextField
                      label={`${label}: what must the sender do?`}
                      name={`${type}_condition`}
                      hint="For example: pack it in a box and declare it."
                      maxLength={150}
                      value={said.condition ?? ""}
                      onChange={(event) => say({ condition: event.target.value })}
                      error={errors[`${type}_condition`]}
                    />
                  ) : null}
                </Fragment>
              );
            })}
            <TextField
              label="Largest parcel (optional)"
              name="max_size"
              hint="For example: 60 × 40 × 40 cm."
              maxLength={200}
              value={maxSize}
              onChange={(event) => setEdits({ ...edits, maxSize: event.target.value })}
              error={errors.max_size}
            />
            <SendFields context={context} source={source} onSource={setSource} errors={errors} busy={busy} error={error} />
          </>
        )}
      </Form>
    </Panel>
  );
}

export function ContributeProvider({ context }: RouteProps) {
  return <WithNames context={context}>{(names) => <ProviderForm context={context} names={names} />}</WithNames>;
}

function ModeForm({ context, names }: { context: PortalContext; names: ListedNames }) {
  const [label, setLabel] = useState("");
  const [description, setDescription] = useState("");
  const [source, setSource] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const { busy, error, send } = useSend(context);

  const submit = () => {
    const found = { ...sendErrors(context, source) };
    if (!slugId(label)) found.label = "Enter a name with letters.";
    else if (findMode(names.modes, label)) found.label = "This transport type is already listed.";
    setErrors(found);
    if (hasErrors(found)) return;
    void send([{ label: `Transport type: ${label.trim()}`, request: modeDraft(label, description, source) }], {
      ticket: { route: label.trim(), places: description.trim(), rows: sentRows({}, source) },
      again: AGAIN.mode,
    });
  };

  return (
    <Panel>
      <Form errors={errors} onSubmit={submit}>
        <TextField label="Transport type" name="label" hint="For example: boda boda, or bus parcel service." value={label} onChange={(event) => setLabel(event.target.value)} error={errors.label} />
        <TextAreaField label="Description (optional)" name="description" value={description} onChange={(event) => setDescription(event.target.value)} />
        <SendFields context={context} source={source} onSource={setSource} errors={errors} busy={busy} error={error} />
      </Form>
    </Panel>
  );
}

export function ContributeMode({ context }: RouteProps) {
  return <WithNames context={context}>{(names) => <ModeForm context={context} names={names} />}</WithNames>;
}

export function ContributionSuccess({ context }: RouteProps) {
  // Opening the page again forgets what was sent.
  const again = context.sent?.again ?? AGAIN.price;
  return (
    <>
      <div className="stack">
        <p className="intro">A reviewer will check it before it goes live.</p>
        <div className="actions">
          <Link className="button button-primary" to={again.path} navigate={context.navigate}>
            {again.label}
          </Link>
          <a className="link" href="/">
            Compare prices
          </a>
        </div>
      </div>
      {context.sent ? <Ticket {...context.sent.ticket} label="What you sent" /> : null}
    </>
  );
}
