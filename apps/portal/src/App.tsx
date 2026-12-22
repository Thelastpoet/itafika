import type * as React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { getReferenceExport } from "./api.js";
import {
  ContributeHome,
  ContributeMode,
  ContributeProvider,
  ContributeRate,
  ContributeZone,
  ContributionSuccess,
} from "./contribute.js";
import { isStaffRoute, matchRoute, routeTitle } from "./router.js";
import type { RouteName } from "./router.js";
import {
  ModerateChangeLog,
  ModerateQueue,
  ModerateSubmission,
  ProviderBookingDetail,
  ProviderBookings,
  ProviderRateSubmission,
  StaffSignIn,
} from "./staff.js";
import { toReferenceData } from "./types.js";
import type { PortalContext, ReferenceData, RouteProps } from "./types.js";
import { Link, Panel, classNames, errorText } from "./ui.js";

const PAGES: Record<RouteName, React.ComponentType<RouteProps>> = {
  "contribute-home": ContributeHome,
  "contribute-rate": ContributeRate,
  "contribute-zone": ContributeZone,
  "contribute-provider": ContributeProvider,
  "contribute-mode": ContributeMode,
  "contribute-success": ContributionSuccess,
  "staff-signin": StaffSignIn,
  "moderate-queue": ModerateQueue,
  "moderate-submission": ModerateSubmission,
  "moderate-change-log": ModerateChangeLog,
  "provider-rate-submission": ProviderRateSubmission,
  "provider-bookings": ProviderBookings,
  "provider-booking-detail": ProviderBookingDetail,
  "not-found": NotFound,
};

const PUBLIC_NAV: Array<{ to: string; label: string; routes: RouteName[] }> = [
  { to: "/contribute/rate", label: "Add a price", routes: ["contribute-rate"] },
];
const MODERATOR_NAV: typeof PUBLIC_NAV = [
  { to: "/staff/moderate", label: "Review queue", routes: ["moderate-queue", "moderate-submission"] },
  { to: "/staff/moderate/change-log", label: "Change history", routes: ["moderate-change-log"] },
];
const PROVIDER_NAV: typeof PUBLIC_NAV = [
  { to: "/staff/provider", label: "Bookings", routes: ["provider-bookings", "provider-booking-detail"] },
  { to: "/staff/provider/submissions/rate", label: "Prices", routes: ["provider-rate-submission"] },
];

function NotFound({ context }: RouteProps) {
  return (
    <Panel>
      <p>There is nothing at this address.</p>
      <p>
        <Link to="/contribute" navigate={context.navigate}>
          Go to the home page
        </Link>
      </p>
    </Panel>
  );
}

export default function App() {
  const [path, setPath] = useState(window.location.pathname);
  const [reference, setReference] = useState<ReferenceData | null>(null);
  const [referenceError, setReferenceError] = useState<string | null>(null);
  const [contributorName, setContributorName] = useState("");
  const [moderatorToken, setModeratorToken] = useState("");
  const [providerToken, setProviderToken] = useState("");
  const [sentItems, setSentItems] = useState<string[]>([]);

  useEffect(() => {
    const onPopState = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const refreshReference = useCallback(async () => {
    setReferenceError(null);
    try {
      setReference(toReferenceData(await getReferenceExport()));
    } catch (error) {
      setReferenceError(errorText(error));
    }
  }, []);

  useEffect(() => {
    void refreshReference();
  }, [refreshReference]);

  const match = useMemo(() => matchRoute(path), [path]);
  const title = routeTitle(match.name);

  useEffect(() => {
    document.title = `${title} | Itafika`;
  }, [title]);

  // Move focus to the new page's heading, so keyboard and screen-reader users start there.
  const heading = useRef<HTMLHeadingElement>(null);
  const shownPath = useRef(path);
  useEffect(() => {
    if (shownPath.current === path) return;
    shownPath.current = path;
    heading.current?.focus();
  }, [path]);

  const navigate = useCallback((next: string) => {
    if (next !== window.location.pathname) window.history.pushState({}, "", next);
    setPath(next);
    window.scrollTo(0, 0);
  }, []);

  const context: PortalContext = {
    reference,
    referenceError,
    refreshReference,
    contributorName,
    setContributorName,
    moderatorToken,
    setModeratorToken,
    providerToken,
    setProviderToken,
    sentItems,
    setSentItems,
    navigate,
  };

  const staff = isStaffRoute(match.name);
  const nav = staff ? [...(moderatorToken ? MODERATOR_NAV : []), ...(providerToken ? PROVIDER_NAV : [])] : PUBLIC_NAV;
  const Page = PAGES[match.name];

  return (
    <>
      <header className="site-header">
        <div className="wrap">
          <a href="/" className="name">
            Itafika
          </a>
          <nav aria-label="Main">
            {nav.map(({ to, label, routes }) => (
              <Link key={to} to={to} navigate={navigate} current={routes.includes(match.name)}>
                {label}
              </Link>
            ))}
            {!staff ? (
              <Link to="/staff" navigate={navigate}>
                Staff sign-in
              </Link>
            ) : null}
            {staff && (moderatorToken || providerToken) ? (
              <button
                type="button"
                onClick={() => {
                  setModeratorToken("");
                  setProviderToken("");
                  navigate("/staff");
                }}
              >
                Sign out
              </button>
            ) : null}
          </nav>
        </div>
      </header>
      <main className={classNames(staff ? "staff" : "public", match.name === "contribute-home" && "home")}>
        <div className="wrap">
          <h1 ref={heading} tabIndex={-1}>
            {title}
          </h1>
          <Page key={match.name} context={context} params={match.params} />
        </div>
      </main>
      {staff ? null : (
        <footer>
          <div className="wrap">
            <div>
              <strong>
                <span lang="sw">Itafika</span> Tuu.
              </strong>
              <p>Free and open source under the MIT licence.</p>
            </div>
            <nav aria-label="Project">
              <a href="https://github.com/Thelastpoet/itafika/blob/main/docs/status.md">What works today</a>
              <a href="https://github.com/Thelastpoet/itafika/blob/main/LICENSE">Licence</a>
            </nav>
          </div>
        </footer>
      )}
    </>
  );
}
