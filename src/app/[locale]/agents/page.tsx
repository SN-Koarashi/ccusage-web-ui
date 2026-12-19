import { Suspense } from "react";

import { AgentsPage } from "@/components/agents/AgentsPage";
import { PageSkeleton } from "@/components/dashboard/DataStates";

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AgentsPage />
    </Suspense>
  );
}
