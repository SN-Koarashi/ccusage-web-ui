"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useHydrated } from "@/lib/useHydrated";
import type { SessionsPayload, UsageErrorPayload, UsagePayload } from "./types";

const USAGE_KEY = ["usage"] as const;
const SESSIONS_KEY = ["sessions"] as const;
export const REFRESH_KEY = ["refresh"] as const;

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  const body = (await res.json()) as T | UsageErrorPayload;
  if (!res.ok || (typeof body === "object" && body != null && "error" in body)) {
    throw new Error((body as UsageErrorPayload).error ?? `HTTP ${res.status}`);
  }
  return body as T;
}

const fetchUsage = (refresh = false) =>
  getJson<UsagePayload>(`/api/usage${refresh ? "?refresh=1" : ""}`);

/**
 * The server always renders without data. A component can hydrate after its
 * query has already resolved (the app shell starts the fetch while a Suspense
 * boundary further down is still streaming), so until the calling component
 * has hydrated this reports "pending": its first client render then matches
 * the server HTML, and the data shows on the next render.
 */
function useHydratedQuery<T>(query: {
  data: T | undefined;
  error: Error | null;
  isPending: boolean;
  isFetching: boolean;
  refetch: () => unknown;
}) {
  const hydrated = useHydrated();
  return {
    data: hydrated ? query.data : undefined,
    error: hydrated ? query.error : null,
    isPending: !hydrated || query.isPending,
    isFetching: hydrated && query.isFetching,
    refetch: query.refetch,
  };
}

/** The full fact table. Filtering and aggregation happen in the browser. */
export function useUsage() {
  return useHydratedQuery<UsagePayload>(
    useQuery({
      queryKey: USAGE_KEY,
      queryFn: () => fetchUsage(),
      // A stale snapshot means the server is already re-running ccusage:
      // check back soon instead of waiting for the regular interval.
      refetchInterval: (q) => (q.state.data?.stale ? 3_000 : 60_000),
    }),
  );
}

/** All Claude Code sessions; pages filter them by date range themselves. */
export function useSessions() {
  return useHydratedQuery<SessionsPayload>(
    useQuery({
      queryKey: SESSIONS_KEY,
      queryFn: () => getJson<SessionsPayload>("/api/sessions"),
      refetchInterval: 60_000,
    }),
  );
}

/** Re-runs ccusage on the server, bypassing its cache. */
export function useRefreshUsage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: REFRESH_KEY,
    mutationFn: () => fetchUsage(true),
    onSuccess: (data) => {
      queryClient.setQueryData(USAGE_KEY, data);
      // Sessions come from the same server snapshot.
      void queryClient.invalidateQueries({ queryKey: SESSIONS_KEY });
    },
  });
}
