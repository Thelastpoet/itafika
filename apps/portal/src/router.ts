export type RouteName =
  | "contribute-home"
  | "contribute-rate"
  | "contribute-zone"
  | "contribute-provider"
  | "contribute-mode"
  | "contribute-success"
  | "staff-signin"
  | "moderate-queue"
  | "moderate-submission"
  | "moderate-change-log"
  | "provider-rate-submission"
  | "provider-bookings"
  | "provider-booking-detail"
  | "not-found";

export interface RouteMatch {
  name: RouteName;
  params: Record<string, string>;
}

const ROUTE_TITLES: Record<RouteName, string> = {
  "contribute-home": "Tell us what delivery really costs",
  "contribute-rate": "Add a delivery price",
  "contribute-zone": "Add a place",
  "contribute-provider": "Add a transporter",
  "contribute-mode": "Add a transport type",
  "contribute-success": "Thank you",
  "staff-signin": "Staff sign-in",
  "moderate-queue": "Review queue",
  "moderate-submission": "Review submission",
  "moderate-change-log": "Change history",
  "provider-rate-submission": "Update your prices",
  "provider-bookings": "Bookings",
  "provider-booking-detail": "Booking",
  "not-found": "Page not found",
};

const STAFF_ROUTES = new Set<RouteName>([
  "staff-signin",
  "moderate-queue",
  "moderate-submission",
  "moderate-change-log",
  "provider-rate-submission",
  "provider-bookings",
  "provider-booking-detail",
]);

export function routeTitle(name: RouteName): string {
  return ROUTE_TITLES[name];
}

export function isStaffRoute(name: RouteName): boolean {
  return STAFF_ROUTES.has(name);
}

function normalizePath(pathname: string): string {
  if (pathname === "/") return "/contribute";
  return pathname.replace(/\/+$/, "") || "/";
}

export function matchRoute(pathname: string): RouteMatch {
  const path = normalizePath(pathname);

  const patterns: Array<{ name: RouteName; pattern: RegExp }> = [
    { name: "contribute-success", pattern: /^\/contribute\/success$/ },
    { name: "contribute-rate", pattern: /^\/contribute\/rate$/ },
    { name: "contribute-zone", pattern: /^\/contribute\/zone$/ },
    { name: "contribute-provider", pattern: /^\/contribute\/provider$/ },
    { name: "contribute-mode", pattern: /^\/contribute\/mode$/ },
    { name: "contribute-home", pattern: /^\/contribute$/ },
    { name: "moderate-submission", pattern: /^\/staff\/moderate\/submissions\/([^/]+)$/ },
    { name: "moderate-change-log", pattern: /^\/staff\/moderate\/change-log$/ },
    { name: "moderate-queue", pattern: /^\/staff\/moderate$/ },
    { name: "provider-booking-detail", pattern: /^\/staff\/provider\/bookings\/([^/]+)$/ },
    { name: "provider-rate-submission", pattern: /^\/staff\/provider\/submissions\/rate$/ },
    { name: "provider-bookings", pattern: /^\/staff\/provider(?:\/bookings)?$/ },
    { name: "staff-signin", pattern: /^\/staff$/ },
  ];

  for (const { name, pattern } of patterns) {
    const match = path.match(pattern);
    if (match) {
      if (match[1] === undefined) return { name, params: {} };
      try {
        return { name, params: { id: decodeURIComponent(match[1]) } };
      } catch {
        break; // malformed percent-encoding
      }
    }
  }

  return { name: "not-found", params: {} };
}
