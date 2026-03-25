export type NotificationType =
  | 'project_invitation'
  | 'task_assigned'
  | 'task_completed'
  | 'comment_mention'
  | 'deadline_reminder'
  | 'project_update'
  | 'system_announcement'
  | 'payment_request'
  | 'card_added'
  | 'payment_sent'
  | 'meeting_added'
  | 'meeting_invitation'
  | 'chat_mention'
  | 'image_review'
  | 'file_review'
  | 'review_reply';

export interface Notification {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
  read: boolean;
  email_sent: boolean;
  metadata: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface CreateNotificationParams {
  user_id: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
  metadata?: Record<string, any>;
  send_email?: boolean;
}
