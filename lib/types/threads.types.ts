export interface MessageThread {
  id: string;
  parent_message_id: string;
  channel_id: string;
  project_id: string;
  reply_count: number;
  last_reply_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ThreadReply {
  id: string;
  thread_id: string;
  parent_message_id: string;
  user_id: string;
  content: string;
  is_edited: boolean;
  is_deleted: boolean;
  created_at: string;
  updated_at: string;
}

export interface ThreadReplyWithUser extends ThreadReply {
  user_name: string | null;
  user_email: string | null;
  user_role: string | null;
}

export interface ThreadWithReplies extends MessageThread {
  replies: ThreadReplyWithUser[];
}

export interface CreateThreadReplyRequest {
  content: string;
}

export interface UpdateThreadReplyRequest {
  content: string;
}
