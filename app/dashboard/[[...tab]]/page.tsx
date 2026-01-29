import { DashboardTabs } from "@/components/dashboard/dashboard-tabs";

export default async function DashboardTabPage({
  params,
}: {
  params: Promise<{ tab?: string[] }>;
}) {
  const { tab } = await params;
  return <DashboardTabs tabSegments={tab} />;
}
