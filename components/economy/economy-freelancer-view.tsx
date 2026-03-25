"use client";

import { useRouter } from "next/navigation";
import { useEconomyData } from "@/hooks/use-economy-data";
import { FreelancerEconomyDashboard } from "./freelancer-economy-dashboard";
import type { PermissionKey } from "@/lib/permissions/types";
import { useAuth } from "@/contexts/auth-context";

interface EconomyFreelancerViewProps {
  projectId: string;
  can: (key: PermissionKey) => boolean;
}

export function EconomyFreelancerView({ projectId, can }: EconomyFreelancerViewProps) {
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?.id;
  const { wallet, walletPayoutLines, completedVideos, loading } = useEconomyData(projectId, userId);

  return (
    <FreelancerEconomyDashboard
      wallet={wallet}
      walletPayoutLines={walletPayoutLines}
      completedVideos={completedVideos}
      loading={loading}
      onViewVideo={(videoId) => router.push(`/dashboard/board?video=${videoId}`)}
      can={can}
    />
  );
}
