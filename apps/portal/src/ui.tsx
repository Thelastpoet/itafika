import { useEffect, useId, useRef, useState } from "react";
import type * as React from "react";

import { visibleOptions } from "./choices.js";
import type { Option } from "./choices.js";

export function classNames(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

export function Link({
  to,
  navigate,
  className,
  current,
  children,
}: {
  to: string;
  navigate: (path: string) => void;
  className?: string;
  current?: boolean;
  children: React.ReactNode;
}) {
  return (
    <a
      href={to}
      className={className}
      aria-current={current ? "page" : undefined}
      onClick={(event) => {
        // Let the browser handle "open in new tab" clicks.
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        navigate(to);
      }}
    >
      {children}
    </a>
  );
}

export function Panel({ title, action, children }: { title?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="panel stack">
      {title || action ? (
        <header className="panel-head">
          {title ? <h2>{title}</h2> : <span />}
          {action}
        </header>
      ) : null}
      {children}
    </section>
  );
}

export function Banner({ tone, children }: { tone?: "danger"; children: React.ReactNode }) {
  return (
    <div className={classNames("banner", tone && `banner-${tone}`)} role={tone === "danger" ? "alert" : "status"}>
      {children}
    </div>
  );
}

export function Button({
  kind = "default",
  type = "button",
  ...props
}: { kind?: "default" | "primary" | "danger" } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className={classNames("button", `button-${kind}`)} type={type} {...props} />;
}

const STATUS_TONES: Record<string, "success" | "danger" | "warning"> = {
  approved: "success",
  accepted: "success",
  delivered: "success",
  rejected: "danger",
  expired: "danger",
  delivery_cancelled: "danger",
  pending: "warning",
  booking_requested: "warning",
};

export function Status({ status, children }: { status: string; children: React.ReactNode }) {
  return <span className={classNames("status", STATUS_TONES[status] && `status-${STATUS_TONES[status]}`)}>{children}</span>;
}

interface FieldProps {
  label: string;
  error?: string;
  hint?: string;
}

function Field({
  label,
  error,
  hint,
  children,
}: FieldProps & {
  children: (control: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => React.ReactNode;
}) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy || undefined })}
      {hint ? (
        <span className="field-hint" id={`${id}-hint`}>
          {hint}
        </span>
      ) : null}
      {error ? (
        <span className="field-error" id={`${id}-error`}>
          {error}
        </span>
      ) : null}
    </div>
  );
}

export function TextField({ label, error, hint, ...props }: FieldProps & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Field label={label} error={error} hint={hint}>
      {(control) => <input className="input" autoComplete="off" {...props} {...control} />}
    </Field>
  );
}

export function SelectField({ label, error, hint, ...props }: FieldProps & React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <Field label={label} error={error} hint={hint}>
      {(control) => <select className="input" {...props} {...control} />}
    </Field>
  );
}

export function TextAreaField({ label, error, hint, ...props }: FieldProps & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <Field label={label} error={error} hint={hint}>
      {(control) => <textarea className="input" rows={3} {...props} {...control} />}
    </Field>
  );
}

/** The choice that means "not listed, let me add it". */
export const NEW = "__new__";

/** Choices to tap. A list longer than `preview` gets a search box, so it stays usable as the data grows. */
/**
 * Short answers sit side by side. With `searchFor`, the options are a list that may grow to
 * hundreds: it shows a few, searches the rest, and folds down to the answer once one is
 * tapped, so the next question is in view on a phone.
 */
export function ChoiceField({
  label,
  name,
  value,
  onChange,
  options,
  error,
  searchFor,
  preview = 4,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly Option[];
  error?: string;
  /** What the list holds, in the plural, such as "towns". */
  searchFor?: string;
  /** How many to show before a search. */
  preview?: number;
}) {
  const id = useId();
  const isList = searchFor !== undefined;
  const [query, setQuery] = useState("");
  const { searchable, matches, shown, hidden } = visibleOptions(options, value, query, isList ? 6 : Infinity, isList ? preview : Infinity);
  const searching = query.trim() !== "";
  const status = !searching ? "" : matches.length === 0 ? `Nothing matches “${query.trim()}”.` : hidden > 0 ? `${hidden} more. Keep typing to find them.` : "";
  const searchLabel = `Search ${options.filter((option) => !option.always).length} ${searchFor}`;

  const field = useRef<HTMLFieldSetElement>(null);
  const byArrowKey = useRef(false);
  const moveFocus = useRef(false);
  const [reopened, setReopened] = useState(false);
  const answer = options.find((option) => option.value === value);
  const folded = isList && answer !== undefined && !reopened;
  // Making a choice settles the error, so it goes away at once.
  const problem = answer ? undefined : error;

  const choose = (choice: string) => {
    setQuery("");
    // Arrow keys choose as they move, so they leave the list open.
    setReopened(byArrowKey.current);
    moveFocus.current = isList && !byArrowKey.current;
    onChange(choice);
  };
  // Folding removes the control that had focus. Focus on a radio, not the search box, keeps the
  // phone keyboard down when the list opens again.
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    field.current?.querySelector<HTMLElement>(folded ? "button" : ":checked")?.focus({ preventScroll: true });
    field.current?.scrollIntoView({ block: "nearest" });
  }, [folded]);

  return (
    <fieldset
      ref={field}
      className="choice"
      role={folded ? undefined : "radiogroup"}
      aria-invalid={problem ? true : undefined}
      aria-describedby={problem ? `${id}-error` : undefined}
      onPointerDown={() => (byArrowKey.current = false)}
      onKeyDown={(event) => (byArrowKey.current = event.key.startsWith("Arrow"))}
    >
      <legend>{label}</legend>
      {folded ? (
        <div className="answer">
          <span>{answer.label}</span>
          <button
            type="button"
            aria-label={`Change ${answer.label}`}
            onClick={() => {
              moveFocus.current = true;
              setReopened(true);
            }}
          >
            Change
          </button>
        </div>
      ) : (
        <div className={isList ? "list" : "inline"}>
          {searchable ? (
            <input
              type="search"
              aria-label={searchLabel}
              placeholder={searchLabel}
              autoComplete="off"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                // Enter picks the only match; it must not send the form.
                event.preventDefault();
                if (searching && matches.length === 1) choose(matches[0]!.value);
              }}
            />
          ) : null}
          {shown.map((option) => (
            <label key={option.value}>
              <input
                type="radio"
                name={`${name}${id}`}
                value={option.value}
                checked={option.value === value}
                onChange={() => choose(option.value)}
              />
              <span>{option.label}</span>
              {option.note ? <small>{option.note}</small> : null}
            </label>
          ))}
        </div>
      )}
      {searchable && !folded ? (
        <span className="field-hint" role="status">
          {status}
        </span>
      ) : null}
      {problem ? (
        <span className="field-error" id={`${id}-error`}>
          {problem}
        </span>
      ) : null}
    </fieldset>
  );
}

/** Common answers to tap, plus "Other" that opens a text box. */
export function ChoiceOrTextField({
  other,
  value,
  onChange,
  options,
  error,
  ...props
}: {
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly Option[];
  error?: string;
  other: { label: string; hint?: string; inputMode?: "decimal"; maxLength?: number };
}) {
  const [typing, setTyping] = useState(value !== "" && !options.some((option) => option.value === value));
  return (
    <>
      <ChoiceField
        {...props}
        options={[...options, { value: NEW, label: "Other" }]}
        value={typing ? NEW : value}
        onChange={(choice) => {
          setTyping(choice === NEW);
          onChange(choice === NEW ? "" : choice);
        }}
        error={error}
      />
      {typing ? (
        <TextField {...other} name={`${props.name}_other`} value={value} onChange={(event) => onChange(event.target.value)} error={error} />
      ) : null}
    </>
  );
}

/** A form that moves focus to the first field with an error after a failed submit. */
export function Form({
  errors,
  onSubmit,
  children,
}: {
  errors: Record<string, string | undefined>;
  onSubmit: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const invalid = ref.current?.querySelector<HTMLElement>("[aria-invalid=true]");
    const control = invalid instanceof HTMLFieldSetElement ? invalid.querySelector("input") : invalid;
    control?.focus();
  }, [errors]);

  return (
    <form
      ref={ref}
      className="stack"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {children}
    </form>
  );
}

export function Details({ items }: { items: Array<[label: string, value: React.ReactNode]> }) {
  return (
    <dl className="details">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

interface AsyncState<T> {
  value: T | null;
  loading: boolean;
  error: string | null;
}

/** Loads on mount and whenever `deps` change. A slow, older answer never replaces a newer one. */
export function useAsync<T>(load: () => Promise<T>, deps: React.DependencyList): AsyncState<T> & { refresh: () => Promise<void> } {
  const [state, setState] = useState<AsyncState<T>>({ value: null, loading: true, error: null });
  const latest = useRef(0);

  const run = async (keepValue: boolean) => {
    const id = ++latest.current;
    setState((current) => ({ value: keepValue ? current.value : null, loading: true, error: null }));
    try {
      const value = await load();
      if (id === latest.current) setState({ value, loading: false, error: null });
    } catch (error) {
      if (id === latest.current) setState((current) => ({ ...current, loading: false, error: errorText(error) }));
    }
  };

  useEffect(() => {
    void run(false);
    return () => {
      latest.current++;
    };
  }, deps);

  return { ...state, refresh: () => run(true) };
}

/** Runs one action at a time, and keeps its error for display. */
export function useAction() {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  return { busy, error, run };
}
