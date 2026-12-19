"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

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

/** The full fact table. Filtering and aggregation happen in the browser. */
export function useUsage() {
  return useQuery({
    queryKey: USAGE_KEY,
    queryFn: () => fetchUsage(),
    // A stale snapshot means the server is already re-running ccusage:
    // check back soon instead of waiting for the regular interval.
    refetchInterval: (query) => (query.state.data?.stale ? 3_000 : 60_000),
  });
}

/** Re-runs ccusage on the server, bypassing its cache. */
export function useRefreshUsage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => fetchUsage(true),
    onSuccess: (data) => queryClient.setQueryData(USAGE_KEY, data),
  });
}
