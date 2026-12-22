import type * as React from "react";
import { useCallback, useEffect, useRef, useState } from "react";

import { getReferenceExport } from "./api.js";
import {
  ContributeHome,
  ContributeMode,
  ContributeProvider,
  ContributeRate,
  ContributeZone,
  ContributionSuccess,
} from "./contribute.js";
import { matchRoute, routeTitle } from "./router.js";
import type { RouteName } from "./router.js";
import { Review } from "./review.js";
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
  review: Review,
  "not-found": NotFound,
};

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

  const route = matchRoute(path);
  const title = routeTitle(route);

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
    sentItems,
    setSentItems,
    navigate,
  };

  const reviewing = route === "review";
  const Page = PAGES[route];

  return (
    <>
      <header className="site-header">
        <div className="wrap">
          <a href="/" className="name">
            Itafika
          </a>
          <nav aria-label="Main">
            {reviewing ? (
              <a href="/cdn-cgi/access/logout">Sign out</a>
            ) : (
              <Link to="/contribute/rate" navigate={navigate} current={route === "contribute-rate"}>
                Add a price
              </Link>
            )}
          </nav>
        </div>
      </header>
      <main className={classNames(reviewing ? "review" : "public", route === "contribute-home" && "home")}>
        <div className="wrap">
          <h1 ref={heading} tabIndex={-1}>
            {title}
          </h1>
          <Page key={route} context={context} />
        </div>
      </main>
      {reviewing ? null : (
        <footer>
          <div className="wrap">
            <div>
              <strong>
                <span lang="sw">Itafika</span> Tuu.
              </strong>
              <p>Free and open source under the MIT licence.</p>
            </div>
            <nav aria-label="Project">
              <a href="https://github.com/Thelastpoet/itafika">GitHub</a>
              <a href="https://github.com/Thelastpoet/itafika/blob/main/docs/status.md">What works today</a>
              <a href="https://github.com/Thelastpoet/itafika/blob/main/LICENSE">Licence</a>
            </nav>
          </div>
        </footer>
      )}
    </>
  );
}
