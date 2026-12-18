// Database types for the public schema, matching the live project after the catalogue migration.
// Regenerate after each migration with: pnpm --filter @atg/db gen  (needs SUPABASE_PROJECT_ID and a Supabase login)

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Enum = Database["public"]["Enums"];

export type Database = {
  __InternalSupabase: { PostgrestVersion: "17.2" };
  public: {
    Tables: {
      audit_log: {
        Row: {
          action: string; after: Json | null; at: string; before: Json | null; id: number;
          row_id: string | null; table_name: string; user_id: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      business_settings: {
        Row: {
          base_currency: string; created_at: string; created_by: string | null; effective_from: string; id: string;
          min_margin_pct: number; rounding_rule: string; vat_registered: boolean;
        };
        Insert: {
          base_currency?: string; created_at?: string; created_by?: string | null; effective_from?: string; id?: string;
          min_margin_pct?: number; rounding_rule?: string; vat_registered?: boolean;
        };
        Update: never;
        Relationships: [];
      };
      categories: {
        Row: {
          created_at: string; created_by: string | null; default_duty_pct: number | null; id: string;
          markup_pct: number | null; name: string; parent_id: string | null; sort_order: number; updated_at: string;
        };
        Insert: {
          created_at?: string; created_by?: string | null; default_duty_pct?: number | null; id?: string;
          markup_pct?: number | null; name: string; parent_id?: string | null; sort_order?: number; updated_at?: string;
        };
        Update: {
          created_at?: string; created_by?: string | null; default_duty_pct?: number | null; id?: string;
          markup_pct?: number | null; name?: string; parent_id?: string | null; sort_order?: number; updated_at?: string;
        };
        Relationships: [
          { foreignKeyName: "categories_parent_id_fkey"; columns: ["parent_id"]; isOneToOne: false; referencedRelation: "categories"; referencedColumns: ["id"] },
        ];
      };
      product_images: {
        Row: {
          alt_text: string | null; created_at: string; created_by: string | null; id: string; product_id: string;
          sort_order: number; storage_path: string;
        };
        Insert: {
          alt_text?: string | null; created_at?: string; created_by?: string | null; id?: string; product_id: string;
          sort_order?: number; storage_path: string;
        };
        Update: {
          alt_text?: string | null; created_at?: string; created_by?: string | null; id?: string; product_id?: string;
          sort_order?: number; storage_path?: string;
        };
        Relationships: [
          { foreignKeyName: "product_images_product_id_fkey"; columns: ["product_id"]; isOneToOne: false; referencedRelation: "products"; referencedColumns: ["id"] },
        ];
      };
      products: {
        Row: {
          barcode: string | null; brand: string | null; category_id: string; created_at: string; created_by: string | null;
          description: string | null; duty_pct: number | null; hs_code: string | null; id: string; markup_pct: number | null;
          name: string; reorder_level: number; sku: string; slug: string; status: Enum["product_status"];
          updated_at: string; web_visible: boolean;
        };
        Insert: {
          barcode?: string | null; brand?: string | null; category_id: string; created_at?: string; created_by?: string | null;
          description?: string | null; duty_pct?: number | null; hs_code?: string | null; id?: string; markup_pct?: number | null;
          name: string; reorder_level?: number; sku?: string; slug: string; status?: Enum["product_status"];
          updated_at?: string; web_visible?: boolean;
        };
        Update: {
          barcode?: string | null; brand?: string | null; category_id?: string; created_at?: string; created_by?: string | null;
          description?: string | null; duty_pct?: number | null; hs_code?: string | null; id?: string; markup_pct?: number | null;
          name?: string; reorder_level?: number; sku?: string; slug?: string; status?: Enum["product_status"];
          updated_at?: string; web_visible?: boolean;
        };
        Relationships: [
          { foreignKeyName: "products_category_id_fkey"; columns: ["category_id"]; isOneToOne: false; referencedRelation: "categories"; referencedColumns: ["id"] },
        ];
      };
      profiles: {
        Row: { created_at: string; full_name: string | null; role: Enum["app_role"]; updated_at: string; user_id: string };
        Insert: { created_at?: string; full_name?: string | null; role?: Enum["app_role"]; updated_at?: string; user_id: string };
        Update: { created_at?: string; full_name?: string | null; role?: Enum["app_role"]; updated_at?: string; user_id?: string };
        Relationships: [];
      };
      supplier_products: {
        Row: {
          created_at: string; created_by: string | null; currency: string; id: string; last_unit_price: number | null;
          preferred: boolean; product_id: string; supplier_id: string; supplier_sku: string | null; updated_at: string;
        };
        Insert: {
          created_at?: string; created_by?: string | null; currency?: string; id?: string; last_unit_price?: number | null;
          preferred?: boolean; product_id: string; supplier_id: string; supplier_sku?: string | null; updated_at?: string;
        };
        Update: {
          created_at?: string; created_by?: string | null; currency?: string; id?: string; last_unit_price?: number | null;
          preferred?: boolean; product_id?: string; supplier_id?: string; supplier_sku?: string | null; updated_at?: string;
        };
        Relationships: [
          { foreignKeyName: "supplier_products_product_id_fkey"; columns: ["product_id"]; isOneToOne: false; referencedRelation: "products"; referencedColumns: ["id"] },
          { foreignKeyName: "supplier_products_supplier_id_fkey"; columns: ["supplier_id"]; isOneToOne: false; referencedRelation: "suppliers"; referencedColumns: ["id"] },
        ];
      };
      suppliers: {
        Row: {
          active: boolean; contact_name: string | null; country: string; created_at: string; created_by: string | null;
          currency: string; email: string | null; id: string; kind: Enum["supplier_kind"]; name: string; notes: string | null;
          payment_terms: string | null; phone: string | null; sacu: boolean; updated_at: string; website: string | null;
        };
        Insert: {
          active?: boolean; contact_name?: string | null; country?: string; created_at?: string; created_by?: string | null;
          currency?: string; email?: string | null; id?: string; kind?: Enum["supplier_kind"]; name: string; notes?: string | null;
          payment_terms?: string | null; phone?: string | null; sacu?: boolean; updated_at?: string; website?: string | null;
        };
        Update: {
          active?: boolean; contact_name?: string | null; country?: string; created_at?: string; created_by?: string | null;
          currency?: string; email?: string | null; id?: string; kind?: Enum["supplier_kind"]; name?: string; notes?: string | null;
          payment_terms?: string | null; phone?: string | null; sacu?: boolean; updated_at?: string; website?: string | null;
        };
        Relationships: [];
      };
      user_preferences: {
        Row: { theme: Enum["theme_mode"]; updated_at: string; user_id: string };
        Insert: { theme?: Enum["theme_mode"]; updated_at?: string; user_id: string };
        Update: { theme?: Enum["theme_mode"]; updated_at?: string; user_id?: string };
        Relationships: [];
      };
    };
    Views: {
      category_tree: {
        Row: {
          ancestor_ids: string[] | null; default_duty_pct: number | null; depth: number | null;
          effective_duty_pct: number | null; effective_markup_pct: number | null; id: string | null;
          markup_pct: number | null; name: string | null; parent_id: string | null; path: string | null;
          sort_key: string[] | null; sort_order: number | null;
        };
        Relationships: [];
      };
      current_business_settings: {
        Row: {
          base_currency: string | null; created_at: string | null; created_by: string | null; effective_from: string | null;
          id: string | null; min_margin_pct: number | null; rounding_rule: string | null; vat_registered: boolean | null;
        };
        Relationships: [];
      };
      product_list: {
        Row: {
          barcode: string | null; brand: string | null; category_ancestor_ids: string[] | null; category_id: string | null;
          category_path: string | null; cover_image_path: string | null; created_at: string | null; duty_pct: number | null;
          effective_duty_pct: number | null; effective_markup_pct: number | null; id: string | null; markup_pct: number | null;
          name: string | null; partner_names: string[] | null; reorder_level: number | null; sku: string | null;
          slug: string | null; status: Enum["product_status"] | null; updated_at: string | null; web_visible: boolean | null;
        };
        Relationships: [];
      };
    };
    Functions: Record<string, never>;
    Enums: {
      app_role: "owner" | "manager" | "clerk" | "viewer";
      product_status: "active" | "archived";
      supplier_kind: "local" | "import";
      theme_mode: "dark" | "light" | "system";
    };
    CompositeTypes: Record<string, never>;
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
export type Views<T extends keyof Database["public"]["Views"]> = Database["public"]["Views"][T]["Row"];
export type Enums<T extends keyof Database["public"]["Enums"]> = Database["public"]["Enums"][T];
