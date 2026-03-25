import { redirect } from "next/navigation";

export default function TemplatesPage() {
  // Legacy path: /dashboard/templates → new path: /templates
  redirect("/templates");
}
