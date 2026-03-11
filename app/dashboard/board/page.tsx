import { redirect } from "next/navigation";

export default function BoardPage() {
  // Legacy path: /dashboard/board → new path: /board
  redirect("/board");
}

