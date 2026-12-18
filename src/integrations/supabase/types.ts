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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      cash_ops: {
        Row: {
          account: string
          amount: number
          created_at: string
          created_by: string | null
          id: string
          note: string
          type: string
        }
        ComputedFields: never
        Insert: {
          account?: string
          amount: number
          created_at?: string
          created_by?: string | null
          id?: string
          note: string
          type: string
        }
        Update: {
          account?: string
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string
          type?: string
        }
        Relationships: []
      }
      clients: {
        Row: {
          address: string
          created_at: string
          debt: number
          id: string
          lat: number | null
          lng: number | null
          name: string
          owner: string
          phone: string
          region: string
        }
        ComputedFields: never
        Insert: {
          address?: string
          created_at?: string
          debt?: number
          id?: string
          lat?: number | null
          lng?: number | null
          name: string
          owner?: string
          phone?: string
          region?: string
        }
        Update: {
          address?: string
          created_at?: string
          debt?: number
          id?: string
          lat?: number | null
          lng?: number | null
          name?: string
          owner?: string
          phone?: string
          region?: string
        }
        Relationships: []
      }
      order_items: {
        Row: {
          id: string
          name: string
          order_id: string
          price: number
          product_id: string | null
          qty: number
          unit: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          name: string
          order_id: string
          price: number
          product_id?: string | null
          qty: number
          unit: string
        }
        Update: {
          id?: string
          name?: string
          order_id?: string
          price?: number
          product_id?: string | null
          qty?: number
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          agent_id: string | null
          client_id: string
          confirmed_at: string | null
          confirmed_by: string | null
          created_at: string
          created_by: string
          delivered_at: string | null
          delivered_by: string | null
          delivery_status: string
          expeditor_id: string | null
          id: string
          number: number
          paid: number
          paid_bank: number
          paid_karta: number
          paid_naqd: number
          stock_deducted: boolean
          total: number
        }
        ComputedFields: never
        Insert: {
          agent_id?: string | null
          client_id: string
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          created_by: string
          delivered_at?: string | null
          delivered_by?: string | null
          delivery_status?: string
          expeditor_id?: string | null
          id?: string
          number?: number
          paid?: number
          paid_bank?: number
          paid_karta?: number
          paid_naqd?: number
          stock_deducted?: boolean
          total?: number
        }
        Update: {
          agent_id?: string | null
          client_id?: string
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          created_by?: string
          delivered_at?: string | null
          delivered_by?: string | null
          delivery_status?: string
          expeditor_id?: string | null
          id?: string
          number?: number
          paid?: number
          paid_bank?: number
          paid_karta?: number
          paid_naqd?: number
          stock_deducted?: boolean
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "orders_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      product_costs: {
        Row: {
          cost_price: number
          product_id: string
        }
        ComputedFields: never
        Insert: {
          cost_price?: number
          product_id: string
        }
        Update: {
          cost_price?: number
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_costs_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          created_at: string
          id: string
          name: string
          sale_price: number
          stock: number
          unit: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          sale_price: number
          stock?: number
          unit?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          sale_price?: number
          stock?: number
          unit?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          id: string
          last_seen: string | null
          lat: number | null
          lng: number | null
          login: string
          name: string
          permissions: NonNullable<Json>
          phone: string
          region: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string
          id: string
          last_seen?: string | null
          lat?: number | null
          lng?: number | null
          login?: string
          name?: string
          permissions?: NonNullable<Json>
          phone?: string
          region?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          last_seen?: string | null
          lat?: number | null
          lng?: number | null
          login?: string
          name?: string
          permissions?: NonNullable<Json>
          phone?: string
          region?: string
        }
        Relationships: []
      }
      return_items: {
        Row: {
          id: string
          name: string
          order_item_id: string
          price: number
          product_id: string | null
          qty: number
          return_id: string
          unit: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          name: string
          order_item_id: string
          price: number
          product_id?: string | null
          qty: number
          return_id: string
          unit: string
        }
        Update: {
          id?: string
          name?: string
          order_item_id?: string
          price?: number
          product_id?: string | null
          qty?: number
          return_id?: string
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "return_items_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: false
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "return_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "return_items_return_id_fkey"
            columns: ["return_id"]
            isOneToOne: false
            referencedRelation: "returns"
            referencedColumns: ["id"]
          },
        ]
      }
      returns: {
        Row: {
          client_id: string
          created_at: string
          created_by: string
          id: string
          order_id: string
          refund: number
          refund_account: string | null
          total: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          created_by: string
          id?: string
          order_id: string
          refund?: number
          refund_account?: string | null
          total?: number
        }
        Update: {
          client_id?: string
          created_at?: string
          created_by?: string
          id?: string
          order_id?: string
          refund?: number
          refund_account?: string | null
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "returns_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "returns_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      visits: {
        Row: {
          agent_id: string
          client_id: string
          created_at: string
          id: string
          lat: number | null
          lng: number | null
          result: string
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          client_id: string
          created_at?: string
          id?: string
          lat?: number | null
          lng?: number | null
          result: string
        }
        Update: {
          agent_id?: string
          client_id?: string
          created_at?: string
          id?: string
          lat?: number | null
          lng?: number | null
          result?: string
        }
        Relationships: [
          {
            foreignKeyName: "visits_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_cash_entry: {
        Args: {
          p_account: string
          p_amount: number
          p_note: string
          p_type: string
        }
        Returns: undefined
      }
      add_cash_op: {
        Args: { p_amount: number; p_note: string; p_type: string }
        Returns: undefined
      }
      add_client: {
        Args: {
          p_address: string
          p_name: string
          p_owner: string
          p_phone: string
        }
        Returns: string
      }
      add_product: {
        Args: {
          p_cost: number
          p_name: string
          p_sale: number
          p_stock: number
          p_unit: string
        }
        Returns: string
      }
      cash_balance: { Args: Record<PropertyKey, never>; Returns: number }
      cash_balances: { Args: Record<PropertyKey, never>; Returns: Json }
      cash_balances_at: { Args: { p_until: string }; Returns: Json }
      check_in: {
        Args: {
          p_client: string
          p_lat?: number
          p_lng?: number
          p_result: string
        }
        Returns: undefined
      }
      claim_role: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["app_role"]
      }
      collect_delivery_payment: {
        Args: { p_karta: number; p_naqd: number; p_order: string }
        Returns: undefined
      }
      confirm_order: {
        Args: { p_expeditor?: string; p_items?: Json; p_order: string }
        Returns: undefined
      }
      create_order: {
        Args: {
          p_agent?: string
          p_client: string
          p_items: Json
          p_paid: number
        }
        Returns: string
      }
      deliver_order: { Args: { p_order: string }; Returns: string }
      has_permission: {
        Args: { _permission: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
      list_agent_names: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          name: string
        }[]
      }
      list_clients: {
        Args: Record<PropertyKey, never>
        Returns: {
          address: string
          created_at: string
          debt: number
          id: string
          lat: number | null
          lng: number | null
          name: string
          owner: string
          phone: string
          region: string
        }[]
        SetofOptions: {
          from: "*"
          to: "clients"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      list_expeditors: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          name: string
        }[]
      }
      pay_debt: {
        Args: { p_amount: number; p_client: string }
        Returns: undefined
      }
      place_order: {
        Args: {
          p_agent?: string
          p_client: string
          p_items: Json
          p_payments: Json
        }
        Returns: string
      }
      process_return: {
        Args: { p_items: Json; p_order: string; p_refund_account?: string }
        Returns: string
      }
      receive_payment: {
        Args: { p_client: string; p_payments: Json }
        Returns: undefined
      }
      receive_stock: {
        Args: { p_id: string; p_qty: number }
        Returns: undefined
      }
      register_shop: {
        Args: {
          p_client?: string
          p_lat?: number
          p_lng?: number
          p_name: string
          p_region: string
        }
        Returns: string
      }
      reset_data: { Args: Record<PropertyKey, never>; Returns: undefined }
      revoke_user_access: { Args: { p_user: string }; Returns: undefined }
      set_user_role: {
        Args: {
          p_role: Database["public"]["Enums"]["app_role"]
          p_user: string
        }
        Returns: undefined
      }
      update_order: {
        Args: { p_items: Json; p_order: string }
        Returns: undefined
      }
      update_product: {
        Args: {
          p_cost: number
          p_id: string
          p_name: string
          p_sale: number
          p_stock: number
          p_unit: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "rahbar" | "agent" | "ekspeditor" | "operator"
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
      app_role: ["rahbar", "agent", "ekspeditor", "operator"],
    },
  },
} as const
