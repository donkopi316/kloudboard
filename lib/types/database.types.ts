export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type MemoryType =
  | 'competitor'
  | 'style_guide'
  | 'principle'
  | 'example'
  | 'reference'
  | 'other'
  | 'learned_principle'
  | 'style_preference'
  | 'content_pattern'
  | 'avoid_pattern'
  | 'golden_hook'
  | 'golden_transition'
  | 'golden_cta'
  | 'golden_structure'
  | 'golden_tone'
  | 'audience_insight'
  | 'topic_expertise'
  | 'brand_voice';

export type MemorySource = 'manual' | 'auto_learned' | 'script_analysis' | 'golden_pattern';
export type MemoryStatus = 'pending' | 'active' | 'rejected';

export interface QualityScores {
  hook_strength?: number;
  structure?: number;
  tone?: number;
  engagement?: number;
  cta?: number;
  overall?: number;
}

export interface Database {
  public: {
    Tables: {
      projects: {
        Row: {
          id: string
          user_id: string
          name: string
          description: string | null
          channel_context: Json | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          name: string
          description?: string | null
          channel_context?: Json | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          description?: string | null
          channel_context?: Json | null
          created_at?: string
          updated_at?: string
        }
      }
      scripts: {
        Row: {
          id: string
          project_id: string
          title: string
          content: string
          status: 'draft' | 'in_progress' | 'completed'
          metadata: Json | null
          finalized: boolean
          finalized_at: string | null
          analysis_completed: boolean
          quality_scores: QualityScores | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          project_id: string
          title: string
          content?: string
          status?: 'draft' | 'in_progress' | 'completed'
          metadata?: Json | null
          finalized?: boolean
          finalized_at?: string | null
          analysis_completed?: boolean
          quality_scores?: QualityScores | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          project_id?: string
          title?: string
          content?: string
          status?: 'draft' | 'in_progress' | 'completed'
          metadata?: Json | null
          finalized?: boolean
          finalized_at?: string | null
          analysis_completed?: boolean
          quality_scores?: QualityScores | null
          created_at?: string
          updated_at?: string
        }
      }
      context_items: {
        Row: {
          id: string
          project_id: string
          type: MemoryType
          title: string
          content: string
          source: MemorySource
          confidence_score: number
          source_script_id: string | null
          status: MemoryStatus
          usage_count: number
          last_used_at: string | null
          relevance_tags: string[]
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          project_id: string
          type: MemoryType
          title: string
          content: string
          source?: MemorySource
          confidence_score?: number
          source_script_id?: string | null
          status?: MemoryStatus
          usage_count?: number
          last_used_at?: string | null
          relevance_tags?: string[]
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          project_id?: string
          type?: MemoryType
          title?: string
          content?: string
          source?: MemorySource
          confidence_score?: number
          source_script_id?: string | null
          status?: MemoryStatus
          usage_count?: number
          last_used_at?: string | null
          relevance_tags?: string[]
          created_at?: string
          updated_at?: string
        }
      }
      pending_memories: {
        Row: {
          id: string
          project_id: string
          source_script_id: string | null
          type: MemoryType
          title: string
          content: string
          reasoning: string
          confidence_score: number
          relevance_tags: string[]
          created_at: string
        }
        Insert: {
          id?: string
          project_id: string
          source_script_id?: string | null
          type: MemoryType
          title: string
          content: string
          reasoning: string
          confidence_score?: number
          relevance_tags?: string[]
          created_at?: string
        }
        Update: {
          id?: string
          project_id?: string
          source_script_id?: string | null
          type?: MemoryType
          title?: string
          content?: string
          reasoning?: string
          confidence_score?: number
          relevance_tags?: string[]
          created_at?: string
        }
      }
      chat_messages: {
        Row: {
          id: string
          script_id: string
          role: 'user' | 'assistant' | 'system'
          content: string
          created_at: string
        }
        Insert: {
          id?: string
          script_id: string
          role: 'user' | 'assistant' | 'system'
          content: string
          created_at?: string
        }
        Update: {
          id?: string
          script_id?: string
          role?: 'user' | 'assistant' | 'system'
          content?: string
          created_at?: string
        }
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
  }
}
