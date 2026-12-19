import { Suspense } from "react";

import { PageSkeleton } from "@/components/dashboard/DataStates";
import { Overview } from "@/components/overview/Overview";

export default function OverviewPage() {
  // Pages read filters from the URL (useSearchParams), which is only known at
  // request time; the boundary keeps the rest of the shell static.
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Overview />
    </Suspense>
  );
}
