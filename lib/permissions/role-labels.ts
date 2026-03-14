export type UiRoleTier = "owner" | "member" | "guest";

export interface RoleLabelInput {
  roleTier?: string | null;
  role?: string | null;
  userType?: string | null;
  isOwner?: boolean | null;
}

export interface RoleLabelResult {
  uiTier: UiRoleTier;
  label: "Owner" | "Member" | "Guest";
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

  if (tier === "guest") {
    return { uiTier: "guest", label: "Guest" };
  }

  // For admin, freelancer, member, or any unknown non-guest tier, treat as Member in UI.
  return { uiTier: "member", label: "Member" };
}

