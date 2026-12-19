import { Suspense } from "react";

import { PageSkeleton } from "@/components/dashboard/DataStates";
import { MatrixPage } from "@/components/matrix/MatrixPage";

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MatrixPage />
    </Suspense>
  );
}
