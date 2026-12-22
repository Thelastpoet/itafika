import type * as React from "react";

export interface TicketProps {
  transporter: string;
  /** For example "Nairobi to Kisumu". */
  route: string;
  /** The exact places, when they say more than the route. */
  places?: string;
  rows: Array<[label: string, value: string, wide?: boolean]>;
  hidden?: boolean;
}

/** The parcel ticket from the public website, holding one price. */
export function Ticket({ transporter, route, places, rows, hidden }: TicketProps): React.ReactNode {
  return (
    <aside className="ticket" aria-label="Price ticket" aria-hidden={hidden || undefined}>
      <div className="top">
        <p className="ticket-transporter">{transporter}</p>
        <p className="way">{route}</p>
        {places ? <p>{places}</p> : null}
      </div>
      <div className="low">
        <dl>
          {rows.map(([label, value, wide]) => (
            <div key={label} className={wide ? "wide" : undefined}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </aside>
  );
}
