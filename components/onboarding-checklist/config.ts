export const OWNER_CHECKLIST_ITEMS = [
  { id: "account_created", label: "Create your account" },
  { id: "profile_setup", label: "Set up your profile" },
  { id: "project_created", label: "Create your first project" },
  { id: "invite_member", label: "Invite a team member", href: "/settings" },
  { id: "set_availability", label: "Set your availability", href: "/settings" },
  { id: "add_payout", label: "Add a payout method", href: "/economy/wallet" },
  { id: "upload_asset", label: "Upload your first asset", href: "/drive" },
] as const;

export const INVITED_CHECKLIST_ITEMS = [
  { id: "account_created", label: "Create your account" },
  { id: "profile_setup", label: "Set up your profile" },
  { id: "set_availability", label: "Set your availability", href: "/settings" },
  { id: "add_payout", label: "Add a payout method", href: "/economy/wallet" },
] as const;
