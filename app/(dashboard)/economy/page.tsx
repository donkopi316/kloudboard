import { Suspense } from "react";
import EconomyPageClient from "./EconomyPageClient";
import { EconomySkeleton } from "@/components/skeletons/economy-skeleton";

export default function EconomyPage() {
  return (
    <Suspense fallback={<EconomySkeleton />}>
      <EconomyPageClient />
    </Suspense>
  );
}
