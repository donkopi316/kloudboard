export interface RevenueShareRule {
  id: string;
  user_id: string;
  project_id: string;
  name: string;
  percentage: number;
  category_ids: string[];
  assigned_to: string | null;
  is_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface RevenueShareRuleFormData {
  name: string;
  percentage: string;
  category_ids: string[];
  assigned_to: string;
  is_enabled: boolean;
}

export interface ApplyRevenueShareResult {
  created: number;
  errors: string[];
}
