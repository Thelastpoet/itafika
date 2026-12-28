import { useState } from "react";
import type * as React from "react";

import { KENYA_COUNTIES, ZONE_TYPE_OPTIONS } from "./constants.js";
import { countyOf } from "./submissions.js";
import type { ZoneRow } from "./types.js";
import { Button, ChoiceField, NEW, TextField } from "./ui.js";
import type { NewZoneValues, PlaceDetailValues } from "./validation.js";

type Errors = Record<string, string | undefined>;

export const EMPTY_ZONE: NewZoneValues = { name: "", type: "stage", town: "", county: "", lat: "", lng: "" };

const COUNTY_OPTIONS = KENYA_COUNTIES.map((county) => ({ value: county, label: county }));

const townsOf = (zones: readonly ZoneRow[]) => [...new Set(zones.map((zone) => zone.town))];

const townOptions = (towns: readonly string[], allowNew: boolean) => [
  ...towns.map((town) => ({ value: town, label: town })),
  ...(allowNew ? [{ value: NEW, label: "Another town", always: true }] : []),
];

/** Fills in the map position for someone standing at the place, instead of asking for coordinates. */
function MapLocation({ values, onChange }: { values: NewZoneValues; onChange: (values: NewZoneValues) => void }) {
  const [state, setState] = useState<"idle" | "finding" | "failed" | "outside">("idle");
  if (!navigator.geolocation) return null;

  const find = () => {
    setState("finding");
    navigator.geolocation.getCurrentPosition(
      ({ coords: { latitude, longitude } }) => {
        if (Math.abs(latitude) > 5 || longitude < 33 || longitude > 42) {
          setState("outside");
          return;
        }
        setState("idle");
        onChange({ ...values, lat: latitude.toFixed(5), lng: longitude.toFixed(5) });
      },
      () => setState("failed"),
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  };

  return (
    <div className="field">
      <div className="actions">
        {values.lat ? (
          <Button onClick={() => onChange({ ...values, lat: "", lng: "" })}>Remove map location</Button>
        ) : (
          <Button onClick={find} disabled={state === "finding"}>
            {state === "finding" ? "Finding you…" : "Use my location"}
          </Button>
        )}
      </div>
      <span className="field-hint" role="status">
        {values.lat
          ? "Map location added."
          : state === "failed"
            ? "We couldn't get your location. You can carry on without it."
            : state === "outside"
              ? "You don't seem to be in Kenya, so we left it out."
              : "Optional. Only if you are at this place now."}
      </span>
    </div>
  );
}

function TownFields({ values, onChange, errors, zones }: ZoneFieldsProps) {
  return (
    <>
      <TextField
        label="Town"
        name="town"
        value={values.town}
        onChange={({ target }) => onChange({ ...values, town: target.value, county: countyOf(target.value, zones) ?? values.county })}
        error={errors.town}
      />
      <ChoiceField
        label="County"
        name="county"
        searchFor="counties"
        preview={0}
        options={COUNTY_OPTIONS}
        value={values.county}
        onChange={(county) => onChange({ ...values, county })}
        error={errors.county}
      />
    </>
  );
}

interface ZoneFieldsProps {
  values: NewZoneValues;
  onChange: (values: NewZoneValues) => void;
  errors: Errors;
  zones: readonly ZoneRow[];
}

function NewPlaceFields({ values, onChange, errors }: Omit<ZoneFieldsProps, "zones">) {
  return (
    <>
      <TextField
        label="Place name"
        name="place_name"
        hint="A stage, office or area people recognise."
        value={values.name}
        onChange={(event) => onChange({ ...values, name: event.target.value })}
        error={errors.name}
      />
      <ChoiceField
        label="What kind of place is it?"
        name="place_type"
        options={ZONE_TYPE_OPTIONS}
        value={values.type}
        onChange={(type) => onChange({ ...values, type })}
        error={errors.type}
      />
      <MapLocation values={values} onChange={onChange} />
    </>
  );
}

/** A town, then a place in it. Both levels can offer to add what is missing. */
export function PlaceField({
  label,
  name,
  zones,
  exclude,
  value,
  onChange,
  error,
  added,
  startTown = "",
}: {
  label: string;
  name: string;
  /** The town to open at. */
  startTown?: string;
  zones: readonly ZoneRow[];
  /** The other end of the route. */
  exclude?: string;
  /** A zone id, NEW, or nothing yet. */
  value: string;
  onChange: (value: string) => void;
  error?: string;
  /** Leave out where people may only choose listed places. */
  added?: { values: NewZoneValues; onChange: (values: NewZoneValues) => void; errors: Errors };
}): React.ReactNode {
  const places = zones.filter((zone) => zone.id !== exclude);
  const towns = townsOf(places);
  const [picked, setPicked] = useState(() => {
    if (value !== NEW) return zones.find((zone) => zone.id === value)?.town ?? startTown;
    return added && towns.includes(added.values.town) ? added.values.town : NEW;
  });
  const town = picked === NEW || towns.includes(picked) ? picked : "";
  const inTown = (choice: string) => places.filter((zone) => zone.town === choice);
  const known = town !== "" && town !== NEW;

  const pickTown = (choice: string) => {
    setPicked(choice);
    if (choice === NEW) added?.onChange(EMPTY_ZONE);
    const found = inTown(choice);
    // Where places can be added, the only one we list may not be the right one, so ask.
    onChange(choice === NEW ? NEW : !added && found.length === 1 ? found[0]!.id : "");
  };

  const pickPlace = (choice: string) => {
    if (choice === NEW) added?.onChange({ ...EMPTY_ZONE, town, county: countyOf(town, zones) ?? "" });
    onChange(choice);
  };

  return (
    <div className="place">
      <ChoiceField
        label={label}
        name={`${name}_town`}
        searchFor="towns"
        options={townOptions(towns, added !== undefined)}
        value={town}
        onChange={pickTown}
        error={error}
      />
      {known && (added || inTown(town).length > 1) ? (
        <ChoiceField
          key={town}
          label={`Where in ${town}?`}
          name={name}
          searchFor="places"
          options={[
            ...inTown(town).map((zone) => ({ value: zone.id, label: zone.name })),
            ...(added ? [{ value: NEW, label: "Somewhere else", always: true }] : []),
          ]}
          value={value}
          onChange={pickPlace}
          error={error}
        />
      ) : null}
      {added && value === NEW ? (
        <div className="place-group stack">
          {known ? null : <TownFields {...added} zones={zones} />}
          <NewPlaceFields {...added} />
        </div>
      ) : null}
    </div>
  );
}

/** What helps someone who is going there. */
export function PlaceDetailFields({
  values,
  onChange,
  errors,
}: {
  values: PlaceDetailValues;
  onChange: (values: PlaceDetailValues) => void;
  errors: Errors;
}) {
  const field = (name: keyof PlaceDetailValues) => ({
    name,
    value: values[name],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => onChange({ ...values, [name]: event.target.value }),
    error: errors[name],
  });
  return (
    <>
      <TextField label="Phone (optional)" hint="The office's own number, not a personal one." inputMode="tel" {...field("phone")} />
      <TextField label="Opening hours (optional)" hint="For example: Mon-Fri 8:00-17:00, Sat 9:00-13:00." maxLength={200} {...field("hours")} />
      <TextField label="How to find it (optional)" hint="For example: ground floor, opposite the bus park." maxLength={200} {...field("directions")} />
    </>
  );
}
