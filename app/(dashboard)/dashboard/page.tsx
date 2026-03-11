import { cookies } from "next/headers";
import DashboardPageClient from "../DashboardPageClient";

export default async function DashboardPage() {
  const cookieStore = await cookies();
  const projectId = cookieStore.get("selectedProjectId")?.value ?? null;

  return <DashboardPageClient initialProjectId={projectId} />;
}

