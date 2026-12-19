import { Suspense } from "react";

import { PageSkeleton } from "@/components/dashboard/DataStates";
import { SettingsPage } from "@/components/settings/SettingsPage";

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SettingsPage />
    </Suspense>
  );
}
