export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      activity_events: {
        Row: {
          created_at: string
          folder_id: string | null
          id: string
          item_id: string | null
          metadata: NonNullable<Json>
          recipient_id: string | null
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          folder_id?: string | null
          id?: string
          item_id?: string | null
          metadata?: NonNullable<Json>
          recipient_id?: string | null
          type: string
          user_id: string
        }
        Update: {
          created_at?: string
          folder_id?: string | null
          id?: string
          item_id?: string | null
          metadata?: NonNullable<Json>
          recipient_id?: string | null
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_events_folder_id_fkey"
            columns: ["folder_id"]
            isOneToOne: false
            referencedRelation: "library_folders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_events_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "library_items"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_study_outputs: {
        Row: {
          content: NonNullable<Json>
          created_at: string
          id: string
          item_id: string | null
          mode: string
          title: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: NonNullable<Json>
          created_at?: string
          id?: string
          item_id?: string | null
          mode: string
          title?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: NonNullable<Json>
          created_at?: string
          id?: string
          item_id?: string | null
          mode?: string
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_study_outputs_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "library_items"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          created_at: string
          id: string
          parts: NonNullable<Json>
          role: string
          thread_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          parts?: NonNullable<Json>
          role: string
          thread_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          parts?: NonNullable<Json>
          role?: string
          thread_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_threads: {
        Row: {
          created_at: string
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      conversation_members: {
        Row: {
          conversation_id: string
          last_read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          last_read_at?: string
          user_id: string
        }
        Update: {
          conversation_id?: string
          last_read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_members_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          created_by: string
          folder_id: string | null
          id: string
          kind: Database["public"]["Enums"]["conversation_kind"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          folder_id?: string | null
          id?: string
          kind: Database["public"]["Enums"]["conversation_kind"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          folder_id?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["conversation_kind"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_folder_id_fkey"
            columns: ["folder_id"]
            isOneToOne: false
            referencedRelation: "library_folders"
            referencedColumns: ["id"]
          },
        ]
      }
      item_notes: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          item_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          item_id: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          item_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_notes_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "library_items"
            referencedColumns: ["id"]
          },
        ]
      }
      library_folders: {
        Row: {
          color: string | null
          created_at: string
          id: string
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          id?: string
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          color?: string | null
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      library_ingestion_runs: {
        Row: {
          char_count: number | null
          created_at: string
          error: string | null
          extracted_text: string | null
          finished_at: string | null
          id: string
          item_id: string
          started_at: string
          status: Database["public"]["Enums"]["ingestion_status"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          char_count?: number | null
          created_at?: string
          error?: string | null
          extracted_text?: string | null
          finished_at?: string | null
          id?: string
          item_id: string
          started_at?: string
          status?: Database["public"]["Enums"]["ingestion_status"]
          user_id: string
        }
        Update: {
          char_count?: number | null
          created_at?: string
          error?: string | null
          extracted_text?: string | null
          finished_at?: string | null
          id?: string
          item_id?: string
          started_at?: string
          status?: Database["public"]["Enums"]["ingestion_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "library_ingestion_runs_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "library_items"
            referencedColumns: ["id"]
          },
        ]
      }
      library_items: {
        Row: {
          created_at: string
          description: string | null
          duration_seconds: number | null
          file_size: number | null
          folder_id: string | null
          id: string
          ingestion_error: string | null
          ingestion_status: Database["public"]["Enums"]["ingestion_status"]
          mime_type: string | null
          pdf_text: string | null
          search_tsv: unknown
          storage_path: string | null
          tags: string[]
          title: string
          type: Database["public"]["Enums"]["library_item_type"]
          updated_at: string
          url: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          duration_seconds?: number | null
          file_size?: number | null
          folder_id?: string | null
          id?: string
          ingestion_error?: string | null
          ingestion_status?: Database["public"]["Enums"]["ingestion_status"]
          mime_type?: string | null
          pdf_text?: string | null
          search_tsv?: unknown
          storage_path?: string | null
          tags?: string[]
          title: string
          type: Database["public"]["Enums"]["library_item_type"]
          updated_at?: string
          url?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          duration_seconds?: number | null
          file_size?: number | null
          folder_id?: string | null
          id?: string
          ingestion_error?: string | null
          ingestion_status?: Database["public"]["Enums"]["ingestion_status"]
          mime_type?: string | null
          pdf_text?: string | null
          search_tsv?: unknown
          storage_path?: string | null
          tags?: string[]
          title?: string
          type?: Database["public"]["Enums"]["library_item_type"]
          updated_at?: string
          url?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "library_items_folder_id_fkey"
            columns: ["folder_id"]
            isOneToOne: false
            referencedRelation: "library_folders"
            referencedColumns: ["id"]
          },
        ]
      }
      library_shares: {
        Row: {
          created_at: string
          folder_id: string | null
          id: string
          item_id: string | null
          owner_id: string
          permission: Database["public"]["Enums"]["share_permission"]
          recipient_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          folder_id?: string | null
          id?: string
          item_id?: string | null
          owner_id: string
          permission?: Database["public"]["Enums"]["share_permission"]
          recipient_id: string
        }
        Update: {
          created_at?: string
          folder_id?: string | null
          id?: string
          item_id?: string | null
          owner_id?: string
          permission?: Database["public"]["Enums"]["share_permission"]
          recipient_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "library_shares_folder_id_fkey"
            columns: ["folder_id"]
            isOneToOne: false
            referencedRelation: "library_folders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "library_shares_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "library_items"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string
          id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          conversation_id: string
          created_at?: string
          id?: string
          sender_id: string
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string
          id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      milestones: {
        Row: {
          achieved_at: string
          created_at: string
          description: string | null
          icon: string | null
          id: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          achieved_at?: string
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          title: string
          user_id: string
        }
        Update: {
          achieved_at?: string
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      profile_directory: {
        Row: {
          avatar_url: string | null
          buddy_availability: string[]
          buddy_listed: boolean
          buddy_note: string | null
          buddy_subjects: string[]
          buddy_time_zone: string | null
          created_at: string
          display_name: string | null
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          buddy_availability?: string[]
          buddy_listed?: boolean
          buddy_note?: string | null
          buddy_subjects?: string[]
          buddy_time_zone?: string | null
          created_at?: string
          display_name?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          buddy_availability?: string[]
          buddy_listed?: boolean
          buddy_note?: string | null
          buddy_subjects?: string[]
          buddy_time_zone?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_directory_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          availability: string[]
          avatar_url: string | null
          bio: string | null
          created_at: string
          display_name: string | null
          id: string
          learning_goals: string[]
          onboarding_completed: boolean
          school: string | null
          skill_level: Database["public"]["Enums"]["skill_level"] | null
          subjects: string[]
          time_zone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          availability?: string[]
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          display_name?: string | null
          id: string
          learning_goals?: string[]
          onboarding_completed?: boolean
          school?: string | null
          skill_level?: Database["public"]["Enums"]["skill_level"] | null
          subjects?: string[]
          time_zone?: string | null
          updated_at?: string
        }
        Update: {
          availability?: string[]
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          learning_goals?: string[]
          onboarding_completed?: boolean
          school?: string | null
          skill_level?: Database["public"]["Enums"]["skill_level"] | null
          subjects?: string[]
          time_zone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      scheduled_sessions: {
        Row: {
          created_at: string
          ends_at: string
          goal_id: string | null
          id: string
          notes: string | null
          reminder_minutes: number | null
          reminder_sent_at: string | null
          starts_at: string
          status: string
          subject: string | null
          time_zone: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_at: string
          goal_id?: string | null
          id?: string
          notes?: string | null
          reminder_minutes?: number | null
          reminder_sent_at?: string | null
          starts_at: string
          status?: string
          subject?: string | null
          time_zone?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          ends_at?: string
          goal_id?: string | null
          id?: string
          notes?: string | null
          reminder_minutes?: number | null
          reminder_sent_at?: string | null
          starts_at?: string
          status?: string
          subject?: string | null
          time_zone?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_sessions_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "study_goals"
            referencedColumns: ["id"]
          },
        ]
      }
      study_goals: {
        Row: {
          created_at: string
          id: string
          status: string
          subject: string | null
          target_date: string | null
          target_minutes: number
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          status?: string
          subject?: string | null
          target_date?: string | null
          target_minutes?: number
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          status?: string
          subject?: string | null
          target_date?: string | null
          target_minutes?: number
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      study_plans: {
        Row: {
          ai_plan: Json | null
          completed_tasks: string[]
          created_at: string
          deadline: string | null
          goal: string | null
          id: string
          source_progress: NonNullable<Json>
          title: string
          topics: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai_plan?: Json | null
          completed_tasks?: string[]
          created_at?: string
          deadline?: string | null
          goal?: string | null
          id?: string
          source_progress?: NonNullable<Json>
          title: string
          topics?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          ai_plan?: Json | null
          completed_tasks?: string[]
          created_at?: string
          deadline?: string | null
          goal?: string | null
          id?: string
          source_progress?: NonNullable<Json>
          title?: string
          topics?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      study_sessions: {
        Row: {
          created_at: string
          duration_minutes: number
          goal_id: string | null
          id: string
          notes: string | null
          started_at: string
          subject: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_minutes: number
          goal_id?: string | null
          id?: string
          notes?: string | null
          started_at?: string
          subject?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          duration_minutes?: number
          goal_id?: string | null
          id?: string
          notes?: string | null
          started_at?: string
          subject?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_sessions_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "study_goals"
            referencedColumns: ["id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          allow_partner_notes: boolean
          created_at: string
          default_share_permission: string
          open_to_matches: boolean
          preferred_availability: string[]
          preferred_skill_levels: string[]
          preferred_subjects: string[]
          public_profile: boolean
          share_goals: boolean
          share_milestones: boolean
          share_session_details: boolean
          share_streak: boolean
          share_total_hours: boolean
          share_weekly_hours: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          allow_partner_notes?: boolean
          created_at?: string
          default_share_permission?: string
          open_to_matches?: boolean
          preferred_availability?: string[]
          preferred_skill_levels?: string[]
          preferred_subjects?: string[]
          public_profile?: boolean
          share_goals?: boolean
          share_milestones?: boolean
          share_session_details?: boolean
          share_streak?: boolean
          share_total_hours?: boolean
          share_weekly_hours?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          allow_partner_notes?: boolean
          created_at?: string
          default_share_permission?: string
          open_to_matches?: boolean
          preferred_availability?: string[]
          preferred_skill_levels?: string[]
          preferred_subjects?: string[]
          public_profile?: boolean
          share_goals?: boolean
          share_milestones?: boolean
          share_session_details?: boolean
          share_streak?: boolean
          share_total_hours?: boolean
          share_weekly_hours?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_comment_item: {
        Args: { _item: string; _user: string }
        Returns: boolean
      }
      can_see_profile: { Args: { _target: string }; Returns: boolean }
      can_view_item: {
        Args: { _item: string; _user: string }
        Returns: boolean
      }
      is_conversation_member: {
        Args: { _conv: string; _user: string }
        Returns: boolean
      }
    }
    Enums: {
      conversation_kind: "dm" | "folder"
      ingestion_status: "queued" | "processing" | "completed" | "failed"
      library_item_type:
        | "pdf"
        | "link"
        | "image"
        | "audio"
        | "video"
        | "youtube"
        | "website"
        | "recording"
      share_permission: "view" | "comment"
      skill_level: "beginner" | "intermediate" | "advanced"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      conversation_kind: ["dm", "folder"],
      ingestion_status: ["queued", "processing", "completed", "failed"],
      library_item_type: [
        "pdf",
        "link",
        "image",
        "audio",
        "video",
        "youtube",
        "website",
        "recording",
      ],
      share_permission: ["view", "comment"],
      skill_level: ["beginner", "intermediate", "advanced"],
    },
  },
} as const
