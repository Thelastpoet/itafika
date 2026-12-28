import type * as React from "react";
import { useCallback, useEffect, useRef, useState } from "react";

import type { ListedNames } from "@itafika/core";

import { getNames } from "./api.js";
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
import { Menu } from "./menu.js";
import { Review } from "./review.js";
import type { PortalContext, RouteProps, Sent } from "./types.js";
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
  const [names, setNames] = useState<ListedNames | null>(null);
  const [namesError, setNamesError] = useState<string | null>(null);
  const [contributorName, setContributorName] = useState("");
  const [sent, setSent] = useState<Sent | null>(null);

  useEffect(() => {
    const onPopState = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const route = matchRoute(path);
  const reviewing = route === "review";

  const refreshNames = useCallback(async () => {
    setNamesError(null);
    try {
      setNames(await getNames());
    } catch (error) {
      setNamesError(errorText(error));
    }
  }, []);

  // The review page loads its own, fuller lists.
  useEffect(() => {
    if (!reviewing) void refreshNames();
  }, [reviewing, refreshNames]);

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
    names,
    namesError,
    refreshNames,
    contributorName,
    setContributorName,
    sent,
    setSent,
    navigate,
  };

  const menu = useRef<HTMLDialogElement>(null);
  const Page = PAGES[route];

  return (
    <>
      <header className={classNames("site-header", !reviewing && "has-bars")}>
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
          {reviewing ? null : (
            <button className="bars" type="button" aria-label="Open menu" aria-haspopup="dialog" onClick={() => menu.current?.showModal()}>
              <i />
              <i />
              <i />
            </button>
          )}
        </div>
      </header>
      {reviewing ? null : <Menu menu={menu} path={path} navigate={navigate} />}
      <main className={classNames(reviewing ? "review" : "public", (route === "contribute-home" || route === "contribute-success") && "home")}>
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
              <p>Free to use. The code is open source.</p>
            </div>
            <nav aria-label="Project">
              <a href="https://github.com/Thelastpoet/itafika">GitHub</a>
              <a href="https://github.com/Thelastpoet/itafika/blob/main/docs/status.md">What works today</a>
              <a href="https://github.com/Thelastpoet/itafika/blob/main/DATA-TERMS.md">Data terms</a>
            </nav>
          </div>
        </footer>
      )}
    </>
  );
}
