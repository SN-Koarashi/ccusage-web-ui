import { serializeFilters, type Filters } from "./filters";

/**
 * Detail page of a project, keeping the range, metric and model filters.
 * Agent/project filters are dropped: the detail page is already one project.
 */
export function projectHref(projectId: string, filters: Filters): string {
  const query = serializeFilters({ ...filters, agents: [], projects: [] }).toString();
  return `/projects/${encodeURIComponent(projectId)}${query ? `?${query}` : ""}`;
}

/** The sessions page with one session open, keeping the date range and metric. */
export function sessionHref(sessionId: string, filters: Filters): string {
  const query = serializeFilters({ ...filters, agents: [], projects: [], models: [] });
  query.set("session", sessionId);
  return `/sessions?${query.toString()}`;
}

/** List page with the same filters. */
export function withFilters(path: string, filters: Filters): string {
  const query = serializeFilters(filters).toString();
  return query ? `${path}?${query}` : path;
}
