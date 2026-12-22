"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useHydrated } from "@/lib/useHydrated";
import type {
  BlocksPayload,
  SessionDetailPayload,
  SessionsPayload,
  SettingsErrors,
  SettingsPayload,
  UsageErrorPayload,
  UsagePayload,
  UserSettings,
} from "./types";

const USAGE_KEY = ["usage"] as const;
const SESSIONS_KEY = ["sessions"] as const;
const BLOCKS_KEY = ["blocks"] as const;
const SETTINGS_KEY = ["settings"] as const;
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
      refetchInterval: (q) => (q.state.data?.stale ? 3_000 : 60_000),
    }),
  );
}

/** Claude billing blocks. The active one moves, so poll more often. */
export function useBlocks() {
  return useHydratedQuery<BlocksPayload>(
    useQuery({
      queryKey: BLOCKS_KEY,
      queryFn: () => getJson<BlocksPayload>("/api/blocks"),
      refetchInterval: (q) => (q.state.data?.stale ? 3_000 : 30_000),
    }),
  );
}

/** Every request of one session; nothing is fetched without an id. */
export function useSessionDetail(id: string | null) {
  return useHydratedQuery<SessionDetailPayload>(
    useQuery({
      queryKey: ["session", id],
      queryFn: () => getJson<SessionDetailPayload>(`/api/sessions/${encodeURIComponent(id!)}`),
      enabled: id != null,
      staleTime: 5 * 60_000,
    }),
  );
}

export function useSettings() {
  return useHydratedQuery<SettingsPayload>(
    useQuery({ queryKey: SETTINGS_KEY, queryFn: () => getJson<SettingsPayload>("/api/settings") }),
  );
}

export class SettingsSaveError extends Error {
  constructor(
    message: string,
    readonly fields: SettingsErrors = {},
  ) {
    super(message);
  }
}

/** Save a settings patch (null resets a field), then reload everything built from it. */
export function useSaveSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: REFRESH_KEY,
    mutationFn: async (patch: { [K in keyof UserSettings]?: UserSettings[K] | null }) => {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const body = (await res.json()) as SettingsPayload & { error?: string; fields?: SettingsErrors };
      if (!res.ok) throw new SettingsSaveError(body.error ?? `HTTP ${res.status}`, body.fields);
      return body as SettingsPayload;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(SETTINGS_KEY, data);
      void queryClient.invalidateQueries({
        predicate: (q) => q.queryKey[0] !== SETTINGS_KEY[0],
      });
    },
  });
}

/** Re-runs ccusage on the server, bypassing its cache. */
export function useRefreshUsage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: REFRESH_KEY,
    mutationFn: () => fetchUsage(true),
    onSuccess: (data) => {
      queryClient.setQueryData(USAGE_KEY, data);
      // Sessions and blocks come from the same server snapshot.
      void queryClient.invalidateQueries({ queryKey: SESSIONS_KEY });
      void queryClient.invalidateQueries({ queryKey: BLOCKS_KEY });
    },
  });
}
