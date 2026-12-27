export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      chat_channels: {
        Row: {
          id: string;
          name: string;
          description: string;
          type: string;
          member_ids: string[];
          pending_invite_ids: string[];
          is_ai: boolean;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id: string;
          name: string;
          description?: string;
          type: string;
          member_ids?: string[];
          pending_invite_ids?: string[];
          is_ai?: boolean;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          description?: string;
          type?: string;
          member_ids?: string[];
          pending_invite_ids?: string[];
          is_ai?: boolean;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      chat_messages: {
        Row: {
          id: string;
          channel_id: string;
          sender_id: string;
          sender_name: string;
          sender_role: string;
          sender_avatar: string | null;
          content: string;
          image_url: string | null;
          file_name: string | null;
          file_data: string | null;
          is_system: boolean;
          is_ai: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          channel_id: string;
          sender_id: string;
          sender_name: string;
          sender_role?: string;
          sender_avatar?: string | null;
          content?: string;
          image_url?: string | null;
          file_name?: string | null;
          file_data?: string | null;
          is_system?: boolean;
          is_ai?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          channel_id?: string;
          sender_id?: string;
          sender_name?: string;
          sender_role?: string;
          sender_avatar?: string | null;
          content?: string;
          image_url?: string | null;
          file_name?: string | null;
          file_data?: string | null;
          is_system?: boolean;
          is_ai?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      attendance: {
        Row: {
          created_at: string;
          date: string;
          id: string;
          login_time: string | null;
          logout_time: string | null;
          status: string;
          total_working_seconds: number;
          user_id: string;
          working_type: Database["public"]["Enums"]["working_type"];
        };
        Insert: {
          created_at?: string;
          date?: string;
          id?: string;
          login_time?: string | null;
          logout_time?: string | null;
          status?: string;
          total_working_seconds?: number;
          user_id: string;
          working_type?: Database["public"]["Enums"]["working_type"];
        };
        Update: {
          created_at?: string;
          date?: string;
          id?: string;
          login_time?: string | null;
          logout_time?: string | null;
          status?: string;
          total_working_seconds?: number;
          user_id?: string;
          working_type?: Database["public"]["Enums"]["working_type"];
        };
        Relationships: [];
      };
      departments: {
        Row: {
          created_at: string;
          id: string;
          name: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          avatar_url: string | null;
          created_at: string;
          department_id: string | null;
          email: string;
          full_name: string;
          id: string;
          joining_date: string;
          role: Database["public"]["Enums"]["app_role"];
          status: string;
          updated_at: string;
          user_id: string;
          working_type: Database["public"]["Enums"]["working_type"];
        };
        Insert: {
          avatar_url?: string | null;
          created_at?: string;
          department_id?: string | null;
          email?: string;
          full_name?: string;
          id?: string;
          joining_date?: string;
          role?: Database["public"]["Enums"]["app_role"];
          status?: string;
          updated_at?: string;
          user_id: string;
          working_type?: Database["public"]["Enums"]["working_type"];
        };
        Update: {
          avatar_url?: string | null;
          created_at?: string;
          department_id?: string | null;
          email?: string;
          full_name?: string;
          id?: string;
          joining_date?: string;
          role?: Database["public"]["Enums"]["app_role"];
          status?: string;
          updated_at?: string;
          user_id?: string;
          working_type?: Database["public"]["Enums"]["working_type"];
        };
        Relationships: [
          {
            foreignKeyName: "profiles_department_id_fkey";
            columns: ["department_id"];
            isOneToOne: false;
            referencedRelation: "departments";
            referencedColumns: ["id"];
          },
        ];
      };
      user_roles: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
      work_sessions: {
        Row: {
          created_at: string;
          id: string;
          login_time: string;
          logout_time: string | null;
          status: string;
          user_id: string;
          working_type: Database["public"]["Enums"]["working_type"];
        };
        Insert: {
          created_at?: string;
          id?: string;
          login_time?: string;
          logout_time?: string | null;
          status?: string;
          user_id: string;
          working_type?: Database["public"]["Enums"]["working_type"];
        };
        Update: {
          created_at?: string;
          id?: string;
          login_time?: string;
          logout_time?: string | null;
          status?: string;
          user_id?: string;
          working_type?: Database["public"]["Enums"]["working_type"];
        };
        Relationships: [];
      };
      individual_reports: {
        Row: {
          id: string;
          recipient_email: string;
          recipient_name: string;
          recipient_user_id: string | null;
          sender_email: string | null;
          sender_name: string | null;
          sender_user_id: string | null;
          title: string;
          feedback: string;
          rating: string;
          assigned_tasks: string;
          date_sent: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          recipient_email: string;
          recipient_name: string;
          recipient_user_id?: string | null;
          sender_email?: string | null;
          sender_name?: string | null;
          sender_user_id?: string | null;
          title: string;
          feedback?: string;
          rating?: string;
          assigned_tasks?: string;
          date_sent?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          recipient_email?: string;
          recipient_name?: string;
          recipient_user_id?: string | null;
          sender_email?: string | null;
          sender_name?: string | null;
          sender_user_id?: string | null;
          title?: string;
          feedback?: string;
          rating?: string;
          assigned_tasks?: string;
          date_sent?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      task_reports: {
        Row: {
          id: string;
          title: string;
          domain: string;
          submitted_by: string;
          user_role: string;
          user_id: string | null;
          user_email: string | null;
          date_submitted: string;
          completed_tasks: Json;
          summary: string;
          cause_for_no_progress: string | null;
          status: string;
          attachment_name: string | null;
          attachment_data: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          domain?: string;
          submitted_by: string;
          user_role?: string;
          user_id?: string | null;
          user_email?: string | null;
          date_submitted?: string;
          completed_tasks?: Json;
          summary?: string;
          cause_for_no_progress?: string | null;
          status?: string;
          attachment_name?: string | null;
          attachment_data?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          domain?: string;
          submitted_by?: string;
          user_role?: string;
          user_id?: string | null;
          user_email?: string | null;
          date_submitted?: string;
          completed_tasks?: Json;
          summary?: string;
          cause_for_no_progress?: string | null;
          status?: string;
          attachment_name?: string | null;
          attachment_data?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      incomplete_tasks: {
        Row: {
          id: string;
          sender_id: string | null;
          sender_name: string;
          sender_email: string;
          sender_role: string;
          task_title: string;
          reason_incomplete: string;
          estimated_completion: string;
          priority: string;
          date_sent: string;
          status: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          sender_id?: string | null;
          sender_name: string;
          sender_email: string;
          sender_role?: string;
          task_title: string;
          reason_incomplete: string;
          estimated_completion?: string;
          priority?: string;
          date_sent?: string;
          status?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          sender_id?: string | null;
          sender_name?: string;
          sender_email?: string;
          sender_role?: string;
          task_title?: string;
          reason_incomplete?: string;
          estimated_completion?: string;
          priority?: string;
          date_sent?: string;
          status?: string;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      is_admin: { Args: never; Returns: boolean };
    };
    Enums: {
      app_role: "ADMIN" | "FRONTEND" | "BACKEND" | "AIML" | "UIUX";
      working_type: "Office" | "Remote" | "Hybrid";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ["ADMIN", "FRONTEND", "BACKEND", "AIML", "UIUX"],
      working_type: ["Office", "Remote", "Hybrid"],
    },
  },
} as const;
