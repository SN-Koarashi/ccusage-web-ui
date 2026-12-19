"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useHydrated } from "@/lib/useHydrated";

import type { UsageErrorPayload, UsagePayload } from "./types";

const USAGE_KEY = ["usage"] as const;

async function fetchUsage(refresh = false): Promise<UsagePayload> {
  const res = await fetch(`/api/usage${refresh ? "?refresh=1" : ""}`, {
    cache: "no-store",
  });
  const body = (await res.json()) as UsagePayload | UsageErrorPayload;
  if (!res.ok || "error" in body) {
    throw new Error("error" in body ? body.error : `HTTP ${res.status}`);
  }
  return body;
}

/**
 * The full fact table. Filtering and aggregation happen in the browser.
 *
 * The server always renders without data. A component can hydrate after the
 * query has already resolved (the app shell starts the fetch while a
 * Suspense boundary further down is still streaming), so until the calling
 * component has hydrated this reports "pending": its first client render then
 * matches the server HTML, and the data shows on the next render.
 */
export function useUsage() {
  const hydrated = useHydrated();
  const query = useQuery({
    queryKey: USAGE_KEY,
    queryFn: () => fetchUsage(),
    // A stale snapshot means the server is already re-running ccusage:
    // check back soon instead of waiting for the regular interval.
    refetchInterval: (q) => (q.state.data?.stale ? 3_000 : 60_000),
  });

  return {
    data: hydrated ? query.data : undefined,
    error: hydrated ? query.error : null,
    isPending: !hydrated || query.isPending,
    isFetching: hydrated && query.isFetching,
    refetch: query.refetch,
  };
}

/** Re-runs ccusage on the server, bypassing its cache. */
export function useRefreshUsage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => fetchUsage(true),
    onSuccess: (data) => queryClient.setQueryData(USAGE_KEY, data),
  });
}
