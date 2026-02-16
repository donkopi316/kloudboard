export interface Task {
  id: string;
  title: string;
  completed: boolean;
  deadline: string | null;
  assigned_to: string | null;
  assigned_to_name?: string | null;
  assigned_to_avatar?: string | null;
  created_at: string;
}
