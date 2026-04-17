"use client";

import { useRouter } from "next/navigation";
import { useEconomyData } from "@/hooks/use-economy-data";
import { FreelancerEconomyDashboard } from "./freelancer-economy-dashboard";
import type { PermissionKey } from "@/lib/permissions/types";
import { useAuth } from "@/contexts/auth-context";
import { buildBoardVideoUrl } from "@/lib/navigation/board-links";

interface EconomyFreelancerViewProps {
  projectId: string;
  can: (key: PermissionKey) => boolean;
  /** From /economy?projectId=&payoutLineId= deep links */
  highlightPayoutLineId?: string;
}

export function EconomyFreelancerView({ projectId, can, highlightPayoutLineId }: EconomyFreelancerViewProps) {
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?.id;
  const { wallet, walletPayoutLines, completedVideos, loading } = useEconomyData(projectId, userId);

  return (
    <FreelancerEconomyDashboard
      projectId={projectId}
      wallet={wallet}
      walletPayoutLines={walletPayoutLines}
      completedVideos={completedVideos}
      loading={loading}
      onViewVideo={(videoId) => router.push(buildBoardVideoUrl(videoId))}
      can={can}
      highlightPayoutLineId={highlightPayoutLineId}
    />
  );
}
