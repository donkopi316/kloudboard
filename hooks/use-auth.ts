import { useAuth as useAuthContext } from "@/contexts/auth-context";

export function useAuth() {
  const authContext = useAuthContext();
  return { user: authContext.user, loading: authContext.loading };
}
