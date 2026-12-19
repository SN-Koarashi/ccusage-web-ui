import { Suspense } from "react";

import { Overview } from "@/components/overview/Overview";

export default function OverviewPage() {
  // Overview reads filters from the URL (useSearchParams), which is only
  // known at request time; the boundary keeps the rest of the shell static.
  return (
    <Suspense>
      <Overview />
    </Suspense>
  );
}
