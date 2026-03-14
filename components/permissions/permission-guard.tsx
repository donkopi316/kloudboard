"use client";

import { ReactNode } from "react";
import { PermissionKey } from "@/lib/permissions";
import { useProjectPermissions } from "@/hooks/use-project-permissions";
import { useProject } from "@/hooks/use-project";

interface PermissionGuardProps {
  require: PermissionKey | PermissionKey[];
  mode?: 'all' | 'any';
  fallback?: ReactNode;
  children: ReactNode;
  showLoading?: boolean;
}

export function PermissionGuard({
  require,
  mode = 'all',
  fallback = null,
  children,
  showLoading = false,
}: PermissionGuardProps) {
  const { projectId } = useProject();
  const { helpers, loading } = useProjectPermissions(projectId);

  if (loading && showLoading) {
    return <div className="animate-pulse h-4 w-24 bg-muted rounded" />;
  }

  if (!helpers) {
    return <>{fallback}</>;
  }

  const permissions = Array.isArray(require) ? require : [require];
  const hasPermission = mode === 'all'
    ? helpers.canAll(...permissions)
    : helpers.canAny(...permissions);

  if (!hasPermission) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}

interface PermissionGateProps {
  require: PermissionKey;
  children: (allowed: boolean, reason?: string) => ReactNode;
}

export function PermissionGate({ require, children }: PermissionGateProps) {
  const { projectId } = useProject();
  const { helpers } = useProjectPermissions(projectId);

  if (!helpers) {
    return <>{children(false, 'Loading')}</>;
  }

  const result = helpers.check(require);
  const reason = result.reason === 'tier_locked'
    ? 'Upgrade required'
    : result.reason === 'owner_only'
      ? 'Owner only'
      : result.reason === 'denied'
        ? 'Permission denied'
        : undefined;

  return <>{children(result.allowed, reason)}</>;
}

interface RequireOwnerProps {
  fallback?: ReactNode;
  children: ReactNode;
}

export function RequireOwner({ fallback = null, children }: RequireOwnerProps) {
  const { projectId } = useProject();
  const { isOwner, loading } = useProjectPermissions(projectId);

  if (loading) return null;
  if (!isOwner) return <>{fallback}</>;

  return <>{children}</>;
}

interface RequireAdminProps {
  fallback?: ReactNode;
  children: ReactNode;
}

export function RequireAdmin({ fallback = null, children }: RequireAdminProps) {
  const { projectId } = useProject();
  const { tier, isOwner, loading } = useProjectPermissions(projectId);

  const isAdminTier = (tier as unknown as string) === 'admin';

  if (loading) return null;
  if (!isOwner && !isAdminTier) return <>{fallback}</>;

  return <>{children}</>;
}
