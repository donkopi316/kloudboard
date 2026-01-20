import { useAuth } from "@/contexts/auth-context";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export async function checkPermission(
  projectId: string,
  permission: string
): Promise<boolean> {
  const supabase = await createClient();
  const user = useAuth();
  if (!user) {
    return false;
  }

  const { data: project } = await supabase
    .from("projects")
    .select("user_id")
    .eq("id", projectId)
    .single();

  if (project?.user_id === user.user.id) {
    return true;
  }

  const { data: permissions } = await supabase.rpc(
    "get_user_project_permissions",
    { p_project_id: projectId, p_user_id: user.user.id }
  );

  if (!permissions || permissions.length === 0) {
    return false;
  }

  return permissions[0][permission] === true;
}

export async function requirePermission(
  projectId: string,
  permission: string,
  redirectTo: string = "/dashboard"
) {
  const hasPermission = await checkPermission(projectId, permission);
  
  if (!hasPermission) {
    redirect(redirectTo);
  }
}
