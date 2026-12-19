import { Suspense } from "react";

import { BlocksPage } from "@/components/blocks/BlocksPage";
import { PageSkeleton } from "@/components/dashboard/DataStates";

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <BlocksPage />
    </Suspense>
  );
}
