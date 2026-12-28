export type RouteName =
  | "contribute-home"
  | "contribute-rate"
  | "contribute-zone"
  | "contribute-provider"
  | "contribute-mode"
  | "contribute-success"
  | "review"
  | "not-found";

const ROUTE_TITLES: Record<RouteName, string> = {
  "contribute-home": "Tell us what delivery really costs",
  "contribute-rate": "Add a delivery price",
  "contribute-zone": "Add or correct a place",
  "contribute-provider": "Add or correct a transporter",
  "contribute-mode": "Add a transport type",
  "contribute-success": "Thank you",
  review: "Suggestions",
  "not-found": "Page not found",
};

export function routeTitle(name: RouteName): string {
  return ROUTE_TITLES[name];
}

function normalizePath(pathname: string): string {
  if (pathname === "/") return "/contribute";
  return pathname.replace(/\/+$/, "") || "/";
}

export function matchRoute(pathname: string): RouteName {
  const path = normalizePath(pathname);

  const patterns: Array<{ name: RouteName; pattern: RegExp }> = [
    { name: "contribute-success", pattern: /^\/contribute\/success$/ },
    { name: "contribute-rate", pattern: /^\/contribute\/rate$/ },
    { name: "contribute-zone", pattern: /^\/contribute\/zone$/ },
    { name: "contribute-provider", pattern: /^\/contribute\/provider$/ },
    { name: "contribute-mode", pattern: /^\/contribute\/mode$/ },
    { name: "contribute-home", pattern: /^\/contribute$/ },
    { name: "review", pattern: /^\/review$/ },
  ];

  return patterns.find(({ pattern }) => pattern.test(path))?.name ?? "not-found";
}
