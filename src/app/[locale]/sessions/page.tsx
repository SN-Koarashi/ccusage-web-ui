import { Suspense } from "react";

import { PageSkeleton } from "@/components/dashboard/DataStates";
import { SessionsPage } from "@/components/sessions/SessionsPage";

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SessionsPage />
    </Suspense>
  );
}
