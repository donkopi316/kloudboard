import { cookies } from "next/headers";
import ChatPageClient from "./ChatPageClient";

export default async function ChatPage() {
  const cookieStore = await cookies();
  const projectId = cookieStore.get("selectedProjectId")?.value ?? null;

  return <ChatPageClient initialProjectId={projectId} />;
}

