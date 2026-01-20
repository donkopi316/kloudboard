
export interface MessageReaction {
  id: string;
  message_id: string;
  user_id: string;
  emoji: string;
  created_at: string;
}

export interface ReactionGroup {
  emoji: string;
  count: number;
  users: string[];
  hasReacted: boolean;
}

export interface AddReactionRequest {
  emoji: string;
}

export interface AddReactionResponse {
  success: boolean;
  reaction: MessageReaction;
}

export interface RemoveReactionResponse {
  success: boolean;
  message: string;
}

export interface ListReactionsResponse {
  reactions: MessageReaction[];
  grouped: ReactionGroup[];
}
