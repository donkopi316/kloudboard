import { cookies } from "next/headers";
import DrivePageClient from "./DrivePageClient 2";

export default async function DrivePage() {
  const cookieStore = await cookies();
  const projectId = cookieStore.get("selectedProjectId")?.value ?? null;

  return <DrivePageClient initialProjectId={projectId} />;
}

