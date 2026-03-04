import { cookies } from "next/headers";
import EconomyPageClient from "./EconomyPageClient";

export default async function EconomyPage() {
  const cookieStore = await cookies();
  const projectId = cookieStore.get("selectedProjectId")?.value ?? null;

  return <EconomyPageClient initialProjectId={projectId} />;
}

