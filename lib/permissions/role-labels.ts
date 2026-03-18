export type UiRoleTier = "owner" | "member" | "guest";

export interface RoleLabelInput {
  roleTier?: string | null;
  role?: string | null;
  userType?: string | null;
  isOwner?: boolean | null;
}

export interface RoleLabelResult {
  uiTier: UiRoleTier;
  label: "Owner" | "Admin" | "Member" | "Guest";
}

function normalizeTierString(value?: string | null): string {
  return (value || "").trim().toLowerCase();
}

export function getRoleLabel(input: RoleLabelInput): RoleLabelResult {
  const { roleTier, role, userType, isOwner } = input;

  if (isOwner) {
    return { uiTier: "owner", label: "Owner" };
  }

  const tier = normalizeTierString(roleTier) || normalizeTierString(userType) || normalizeTierString(role);
  const normalizedRole = normalizeTierString(role);
  const normalizedUserType = normalizeTierString(userType);

  if (tier === "admin" || normalizedRole === "admin" || normalizedUserType === "admin") {
    // Admins are elevated members with management permissions.
    return { uiTier: "member", label: "Admin" };
  }

  if (tier === "guest") {
    return { uiTier: "guest", label: "Guest" };
  }

  // For freelancer, member, or any unknown non-guest tier, treat as Member in UI.
  return { uiTier: "member", label: "Member" };
}

