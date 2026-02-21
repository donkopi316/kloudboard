export const OWNER_CHECKLIST_ITEMS = [
  { id: "account_created", label: "Create your account" },
  { id: "profile_setup", label: "Set up your profile" },
  { id: "project_created", label: "Create your first project" },
  { id: "invite_member", label: "Invite a team member", href: "/dashboard/settings" },
  { id: "set_availability", label: "Set your availability", href: "/dashboard/settings" },
  { id: "add_payout", label: "Add a payout method", href: "/dashboard/economy/wallet" },
  { id: "upload_asset", label: "Upload your first asset", href: "/dashboard/drive" },
] as const;

export const INVITED_CHECKLIST_ITEMS = [
  { id: "account_created", label: "Create your account" },
  { id: "profile_setup", label: "Set up your profile" },
  { id: "set_availability", label: "Set your availability", href: "/dashboard/settings" },
  { id: "add_payout", label: "Add a payout method", href: "/dashboard/economy/wallet" },
] as const;
