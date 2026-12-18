// Database types for the public schema.
// Regenerate after each migration with: pnpm --filter @atg/db gen  (needs SUPABASE_PROJECT_ID and a Supabase login)

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          user_id: string;
          full_name: string | null;
          role: Database["public"]["Enums"]["app_role"];
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          full_name?: string | null;
          role?: Database["public"]["Enums"]["app_role"];
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          full_name?: string | null;
          role?: Database["public"]["Enums"]["app_role"];
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_preferences: {
        Row: { user_id: string; theme: Database["public"]["Enums"]["theme_mode"]; updated_at: string };
        Insert: { user_id: string; theme?: Database["public"]["Enums"]["theme_mode"]; updated_at?: string };
        Update: { user_id?: string; theme?: Database["public"]["Enums"]["theme_mode"]; updated_at?: string };
        Relationships: [];
      };
      business_settings: {
        Row: {
          id: string;
          vat_registered: boolean;
          base_currency: string;
          rounding_rule: string;
          min_margin_pct: number;
          effective_from: string;
          created_at: string;
          created_by: string | null;
        };
        Insert: {
          id?: string;
          vat_registered?: boolean;
          base_currency?: string;
          rounding_rule?: string;
          min_margin_pct?: number;
          effective_from?: string;
          created_at?: string;
          created_by?: string | null;
        };
        Update: {
          id?: string;
          vat_registered?: boolean;
          base_currency?: string;
          rounding_rule?: string;
          min_margin_pct?: number;
          effective_from?: string;
          created_at?: string;
          created_by?: string | null;
        };
        Relationships: [];
      };
      audit_log: {
        Row: {
          id: number;
          table_name: string;
          row_id: string | null;
          action: string;
          before: Json | null;
          after: Json | null;
          user_id: string | null;
          at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Views: {
      current_business_settings: {
        Row: {
          id: string | null;
          vat_registered: boolean | null;
          base_currency: string | null;
          rounding_rule: string | null;
          min_margin_pct: number | null;
          effective_from: string | null;
          created_at: string | null;
          created_by: string | null;
        };
        Relationships: [];
      };
    };
    Functions: Record<string, never>;
    Enums: {
      app_role: "owner" | "manager" | "clerk" | "viewer";
      theme_mode: "dark" | "light" | "system";
    };
    CompositeTypes: Record<string, never>;
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
export type Enums<T extends keyof Database["public"]["Enums"]> = Database["public"]["Enums"][T];
