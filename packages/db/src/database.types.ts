// Database types for the public schema, matching the live project after the reports migration.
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
      business_profile: {
        Row: {
          address: string | null; bank_account_name: string | null; bank_account_no: string | null; bank_branch_code: string | null;
          bank_name: string | null; email: string | null; id: boolean; invoice_footer: string | null; legal_name: string | null;
          payment_terms_days: number; phone: string | null; quote_valid_days: number; registration_no: string | null;
          trading_name: string; updated_at: string; website: string | null;
        };
        Insert: never;
        Update: {
          address?: string | null; bank_account_name?: string | null; bank_account_no?: string | null; bank_branch_code?: string | null;
          bank_name?: string | null; email?: string | null; invoice_footer?: string | null; legal_name?: string | null;
          payment_terms_days?: number; phone?: string | null; quote_valid_days?: number; registration_no?: string | null;
          trading_name?: string; website?: string | null;
        };
        Relationships: [];
      };
      customers: {
        Row: {
          active: boolean; address: string | null; contact_name: string | null; created_at: string; created_by: string | null;
          email: string | null; id: string; name: string; notes: string | null; phone: string | null; updated_at: string; vat_no: string | null;
        };
        Insert: {
          active?: boolean; address?: string | null; contact_name?: string | null; email?: string | null; name: string;
          notes?: string | null; phone?: string | null; vat_no?: string | null;
        };
        Update: {
          active?: boolean; address?: string | null; contact_name?: string | null; email?: string | null; name?: string;
          notes?: string | null; phone?: string | null; vat_no?: string | null;
        };
        Relationships: [];
      };
      documents: {
        Row: {
          bill_to_address: string | null; bill_to_email: string | null; bill_to_name: string | null; bill_to_phone: string | null;
          bill_to_vat_no: string | null; created_at: string; created_by: string | null; customer_id: string | null;
          delivery: number; discount: number; due_date: string | null; from_quote_id: string | null; id: string;
          issue_date: string; issued_at: string | null; kind: Enum["document_kind"]; notes: string | null; number: string | null;
          paid_on: string | null; payment_method: Enum["payment_method"] | null; payment_reference: string | null;
          reference: string | null; sent_at: string | null; sent_to: string | null; status: Enum["document_status"]; updated_at: string;
        };
        Insert: {
          bill_to_address?: string | null; bill_to_email?: string | null; bill_to_name?: string | null; bill_to_phone?: string | null;
          bill_to_vat_no?: string | null; customer_id?: string | null; delivery?: number; discount?: number; due_date?: string | null;
          issue_date?: string; kind: Enum["document_kind"]; notes?: string | null; reference?: string | null;
        };
        Update: {
          bill_to_address?: string | null; bill_to_email?: string | null; bill_to_name?: string | null; bill_to_phone?: string | null;
          bill_to_vat_no?: string | null; customer_id?: string | null; delivery?: number; discount?: number; due_date?: string | null;
          issue_date?: string; notes?: string | null; reference?: string | null; status?: Enum["document_status"];
          paid_on?: string | null; payment_method?: Enum["payment_method"] | null; payment_reference?: string | null;
          sent_at?: string | null; sent_to?: string | null;
        };
        Relationships: [
          { foreignKeyName: "documents_customer_id_fkey"; columns: ["customer_id"]; isOneToOne: false; referencedRelation: "customers"; referencedColumns: ["id"] },
        ];
      };
      document_lines: {
        Row: {
          description: string; document_id: string; id: string; line_total: number; product_id: string | null;
          qty: number; sort_order: number; unit_price: number;
        };
        Insert: { description: string; document_id: string; product_id?: string | null; qty: number; sort_order?: number; unit_price: number };
        Update: { description?: string; product_id?: string | null; qty?: number; sort_order?: number; unit_price?: number };
        Relationships: [
          { foreignKeyName: "document_lines_document_id_fkey"; columns: ["document_id"]; isOneToOne: false; referencedRelation: "documents"; referencedColumns: ["id"] },
          { foreignKeyName: "document_lines_product_id_fkey"; columns: ["product_id"]; isOneToOne: false; referencedRelation: "products"; referencedColumns: ["id"] },
        ];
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
      locations: {
        Row: { created_at: string; id: string; is_default: boolean; name: string };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      shipments: {
        Row: {
          created_at: string; created_by: string | null; currency: string; customs_entry_no: string | null;
          duty_billed: number | null; fx_rate: number | null; id: string; import_vat_billed: number | null;
          invoice_date: string | null; invoice_no: string | null; is_import: boolean; notes: string | null;
          other_charges: number; rand_paid: number | null; received_at: string | null; received_by: string | null;
          received_on: string | null; reference: string; sacu: boolean; status: Enum["shipment_status"];
          supplier_id: string; updated_at: string; vat_in_cost: boolean | null;
        };
        Insert: {
          customs_entry_no?: string | null; duty_billed?: number | null; import_vat_billed?: number | null;
          invoice_date?: string | null; invoice_no?: string | null; notes?: string | null; other_charges?: number;
          rand_paid?: number | null; supplier_id: string;
          // Filled in by the database from the partner.
          currency?: string; is_import?: boolean; sacu?: boolean;
        };
        Update: {
          customs_entry_no?: string | null; duty_billed?: number | null; import_vat_billed?: number | null;
          invoice_date?: string | null; invoice_no?: string | null; notes?: string | null; other_charges?: number;
          rand_paid?: number | null;
        };
        Relationships: [
          { foreignKeyName: "shipments_supplier_id_fkey"; columns: ["supplier_id"]; isOneToOne: false; referencedRelation: "suppliers"; referencedColumns: ["id"] },
        ];
      };
      shipment_lines: {
        Row: {
          charges_zar: number | null; created_at: string; created_by: string | null; customs_value_zar: number | null;
          duty_pct: number; duty_zar: number | null; id: string; import_vat_zar: number | null;
          landed_total_zar: number | null; landed_unit_cost: number | null; product_id: string; qty: number;
          shipment_id: string; unit_price: number; updated_at: string;
        };
        Insert: { duty_pct?: number; product_id: string; qty: number; shipment_id: string; unit_price: number };
        Update: { duty_pct?: number; qty?: number; unit_price?: number };
        Relationships: [
          { foreignKeyName: "shipment_lines_product_id_fkey"; columns: ["product_id"]; isOneToOne: false; referencedRelation: "products"; referencedColumns: ["id"] },
          { foreignKeyName: "shipment_lines_shipment_id_fkey"; columns: ["shipment_id"]; isOneToOne: false; referencedRelation: "shipments"; referencedColumns: ["id"] },
        ];
      };
      stock_movements: {
        Row: {
          created_at: string; created_by: string | null; id: number; location_id: string; note: string | null;
          occurred_on: string; product_id: string; qty: number; source_id: string | null; source_type: string | null;
          type: Enum["movement_type"]; unit_cost: number;
        };
        Insert: never;
        Update: never;
        Relationships: [
          { foreignKeyName: "stock_movements_product_id_fkey"; columns: ["product_id"]; isOneToOne: false; referencedRelation: "products"; referencedColumns: ["id"] },
        ];
      };
      stock_levels: {
        Row: {
          avg_cost: number; last_unit_cost: number | null; location_id: string; on_hand: number; product_id: string;
          total_value: number; updated_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      sales_channels: {
        Row: { active: boolean; created_at: string; id: string; name: string; sort_order: number };
        Insert: { active?: boolean; created_at?: string; id?: string; name: string; sort_order?: number };
        Update: { active?: boolean; created_at?: string; id?: string; name?: string; sort_order?: number };
        Relationships: [];
      };
      adjustment_reasons: {
        Row: { active: boolean; created_at: string; direction: Enum["stock_direction"]; id: string; name: string; sort_order: number };
        Insert: { active?: boolean; created_at?: string; direction: Enum["stock_direction"]; id?: string; name: string; sort_order?: number };
        Update: { active?: boolean; created_at?: string; direction?: Enum["stock_direction"]; id?: string; name?: string; sort_order?: number };
        Relationships: [];
      };
      sales: {
        Row: {
          channel_id: string | null; created_at: string; created_by: string | null; customer_id: string | null; document_id: string | null;
          id: string; note: string | null; reference: string; reversed_at: string | null; sold_on: string; status: Enum["sale_status"];
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      sale_lines: {
        Row: {
          id: string; line_total: number; product_id: string; qty: number; sale_id: string; sort_order: number; unit_cost: number; unit_price: number;
        };
        Insert: never;
        Update: never;
        Relationships: [
          { foreignKeyName: "sale_lines_product_id_fkey"; columns: ["product_id"]; isOneToOne: false; referencedRelation: "products"; referencedColumns: ["id"] },
        ];
      };
      stock_adjustments: {
        Row: {
          adjusted_on: string; created_at: string; created_by: string | null; id: string; note: string | null; product_id: string;
          qty: number; reason_id: string; unit_cost: number;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      stock_counts: {
        Row: {
          category_id: string | null; closed_at: string | null; counted_on: string | null; created_by: string | null; id: string;
          note: string | null; reference: string; scope_label: string; started_at: string; status: Enum["count_status"];
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      stock_count_lines: {
        Row: { count_id: string; counted: number | null; expected: number; id: string; product_id: string };
        Insert: never;
        Update: { counted?: number | null };
        Relationships: [
          { foreignKeyName: "stock_count_lines_product_id_fkey"; columns: ["product_id"]; isOneToOne: false; referencedRelation: "products"; referencedColumns: ["id"] },
        ];
      };
      product_pricing: {
        Row: {
          approved_recommended: number | null; cost_override: number | null; min_margin_pct: number | null; price_set_at: string | null;
          price_set_by: string | null; product_id: string; sell_price: number | null; updated_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [
          { foreignKeyName: "product_pricing_product_id_fkey"; columns: ["product_id"]; isOneToOne: true; referencedRelation: "products"; referencedColumns: ["id"] },
        ];
      };
      stock_value_snapshots: {
        Row: {
          category_id: string; taken_at: string; taken_on: string; units: number; unpriced_units: number; value_cost: number;
          value_sell: number;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      price_history: {
        Row: {
          changed_at: string; changed_by: string | null; id: number; markup_pct: number | null; new_price: number; note: string | null;
          old_price: number | null; pricing_cost: number | null; product_id: string; recommended: number | null;
        };
        Insert: never;
        Update: never;
        Relationships: [
          { foreignKeyName: "price_history_product_id_fkey"; columns: ["product_id"]; isOneToOne: false; referencedRelation: "products"; referencedColumns: ["id"] },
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
      document_list: {
        Row: {
          bill_to_email: string | null; bill_to_name: string | null; created_at: string | null; customer_id: string | null;
          delivery: number | null; discount: number | null; due_date: string | null; from_quote_id: string | null; id: string | null;
          issue_date: string | null; kind: Enum["document_kind"] | null; line_count: number | null; number: string | null;
          overdue: boolean | null; paid_on: string | null; payment_method: Enum["payment_method"] | null; reference: string | null;
          sent_at: string | null; status: Enum["document_status"] | null; subtotal: number | null; total: number | null;
        };
        Relationships: [];
      };
      shipment_list: {
        Row: {
          created_at: string | null; currency: string | null; duty_billed: number | null; foreign_total: number | null;
          id: string | null; import_vat_billed: number | null; invoice_date: string | null; invoice_no: string | null;
          is_import: boolean | null; landed_total: number | null; line_count: number | null; other_charges: number | null;
          rand_paid: number | null; received_on: string | null; reference: string | null;
          status: Enum["shipment_status"] | null; supplier_id: string | null; supplier_name: string | null; unit_count: number | null;
        };
        Relationships: [];
      };
      sale_list: {
        Row: {
          channel_id: string | null; channel_name: string | null; cost: number | null; created_at: string | null; customer_id: string | null;
          customer_name: string | null; document_id: string | null; document_number: string | null; id: string | null; item_count: number | null;
          note: string | null; profit: number | null; reference: string | null; sold_on: string | null; status: Enum["sale_status"] | null;
          total: number | null;
        };
        Relationships: [];
      };
      adjustment_list: {
        Row: {
          adjusted_on: string | null; created_at: string | null; direction: Enum["stock_direction"] | null; id: string | null; note: string | null;
          product_id: string | null; product_name: string | null; qty: number | null; reason_id: string | null; reason_name: string | null;
          sku: string | null; unit_cost: number | null; value: number | null;
        };
        Relationships: [];
      };
      low_stock: {
        Row: {
          category_id: string | null; last_unit_cost: number | null; name: string | null; on_hand: number | null; product_id: string | null;
          reorder_level: number | null; sku: string | null;
        };
        Relationships: [];
      };
      product_pricing_list: {
        Row: {
          approved_recommended: number | null; avg_cost: number | null; below_margin: boolean | null; category_ancestor_ids: string[] | null;
          category_id: string | null; category_path: string | null; cost_override: number | null; effective_min_margin_pct: number | null;
          landed_cost: number | null; last_unit_cost: number | null; margin_pct: number | null; markup_is_custom: boolean | null;
          markup_pct: number | null; min_margin_pct: number | null; name: string | null; on_hand: number | null; price_set_at: string | null;
          pricing_cost: number | null; product_id: string | null; recommended_price: number | null;
          review_reason: "no_price" | "cost_changed" | null; sell_price: number | null; sku: string | null;
          status: Enum["product_status"] | null;
        };
        Relationships: [];
      };
      stock_value_history: {
        Row: { taken_on: string | null; units: number | null; value_cost: number | null; value_sell: number | null };
        Relationships: [];
      };
      product_stock: {
        Row: {
          avg_cost: number | null; has_history: boolean | null; last_unit_cost: number | null; on_hand: number | null;
          product_id: string | null; stock_value: number | null;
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
    Functions: {
      can_see_cost: { Args: Record<string, never>; Returns: boolean };
      dashboard_summary: { Args: { p_from: string; p_to: string }; Returns: Json };
      report_sales: {
        Args: { p_from: string; p_to: string; p_group: string };
        Returns: {
          key: string; label: string; sales: number; qty: number; revenue: number; cost: number | null; profit: number | null;
        }[];
      };
      report_stock_value: {
        Args: { p_group: string };
        Returns: {
          key: string; label: string; products: number; units: number; value_cost: number | null; value_sell: number;
          unpriced_units: number;
        }[];
      };
      report_adjustments: {
        Args: { p_from: string; p_to: string };
        Returns: {
          id: string; adjusted_on: string; product_id: string; product_name: string; sku: string; reason_name: string;
          direction: Enum["stock_direction"]; qty: number; value: number | null; note: string | null;
        }[];
      };
      set_prices: { Args: { p: Json }; Returns: number };
      set_pricing_inputs: { Args: { p_product: string; p_cost_override: number | null; p_min_margin_pct: number | null }; Returns: undefined };
      round_price: { Args: { v: number; rule: string }; Returns: number };
      recommended_price: { Args: { cost: number; markup_pct: number; rule: string }; Returns: number };
      record_sale: { Args: { p: Json }; Returns: string };
      reverse_sale: { Args: { p_sale: string }; Returns: undefined };
      record_adjustment: { Args: { p_product: string; p_reason: string; p_qty: number; p_on?: string; p_note?: string | null }; Returns: string };
      start_stock_count: { Args: { p_category?: string | null; p_note?: string | null }; Returns: string };
      post_stock_count: { Args: { p_count: string; p_on?: string }; Returns: number };
      cancel_stock_count: { Args: { p_count: string }; Returns: undefined };
      receive_shipment: { Args: { p_shipment_id: string; p_received_on?: string }; Returns: undefined };
      reverse_shipment: { Args: { p_shipment_id: string }; Returns: undefined };
      convert_quote_to_invoice: { Args: { p_quote_id: string }; Returns: string };
      correct_opening_stock: { Args: { p_product_id: string; p_qty: number; p_unit_cost: number }; Returns: undefined };
      record_opening_stock: { Args: { p_lines: Json; p_on?: string }; Returns: number };
      allocate_cents: { Args: { total: number; weights: number[] }; Returns: number[] };
      shipment_costing: {
        Args: { p_shipment_id: string };
        Returns: {
          line_id: string; product_id: string; qty: number; unit_price: number; duty_pct: number; fx_rate: number | null;
          customs_value: number; duty_estimate: number; duty: number; import_vat_estimate: number; import_vat: number;
          charges: number; landed_total: number; landed_unit_cost: number; vat_in_cost: boolean;
        }[];
      };
    };
    Enums: {
      app_role: "owner" | "manager" | "clerk" | "viewer";
      document_kind: "quote" | "invoice";
      document_status: "draft" | "issued" | "accepted" | "declined" | "paid" | "cancelled";
      payment_method: "eft" | "cash" | "card" | "other";
      movement_type: "opening" | "receipt" | "receipt_reversal" | "sale" | "return" | "adjustment" | "write_off" | "count_correction";
      shipment_status: "ordered" | "received";
      sale_status: "recorded" | "reversed";
      stock_direction: "in" | "out";
      count_status: "open" | "posted" | "cancelled";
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
