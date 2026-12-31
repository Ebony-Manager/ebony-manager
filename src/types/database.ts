// Generated from the Supabase project schema (project ref jdfkfbopecqvvyxherku).
// Regenerate after any migration with:
//   supabase gen types typescript --project-id jdfkfbopecqvvyxherku > src/types/database.ts
// or via the Supabase MCP `generate_typescript_types` tool.
// Do not edit by hand.
//
// EXCEPCIÓN TEMPORAL: las seis tablas `quote_*` del Cotizador se
// escribieron a mano a partir de
// supabase/migrations/20261013130000_fase1_cotizador.sql, porque la
// migración se aplica desde el SQL Editor. Al regenerar este archivo
// después de aplicarla, este aviso desaparece solo.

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
      quote_alegra: {
        Row: {
          quote_id: string
          status: string
          invoice_id: string | null
          invoice_number: string | null
          error: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          quote_id: string
          status: string
          invoice_id?: string | null
          invoice_number?: string | null
          error?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          quote_id?: string
          status?: string
          invoice_id?: string | null
          invoice_number?: string | null
          error?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      project_designers: {
        Row: { project_id: string; employee_id: string; created_at: string }
        Insert: { project_id: string; employee_id: string; created_at?: string }
        Update: { project_id?: string; employee_id?: string; created_at?: string }
        Relationships: []
      }
      project_deliveries: {
        Row: {
          id: string
          kind: string
          approved_by: string | null
          received_by: string | null
          notes: string | null
          details: Json | null
          project_id: string | null
          project_name: string
          submission_id: string
          delivered_on: string
          client_name: string | null
          client_email: string | null
          client_id_doc: string | null
          address: string | null
          items: string | null
          photo_count: number
          drive_folder_id: string | null
          pdf_file_id: string | null
          files_error: string | null
          raw: Json | null
          created_at: string
        }
        Insert: {
          id?: string
          kind?: string
          approved_by?: string | null
          received_by?: string | null
          notes?: string | null
          details?: Json | null
          project_id?: string | null
          project_name: string
          submission_id: string
          delivered_on: string
          client_name?: string | null
          client_email?: string | null
          client_id_doc?: string | null
          address?: string | null
          items?: string | null
          photo_count?: number
          drive_folder_id?: string | null
          pdf_file_id?: string | null
          files_error?: string | null
          raw?: Json | null
          created_at?: string
        }
        Update: {
          id?: string
          kind?: string
          approved_by?: string | null
          received_by?: string | null
          notes?: string | null
          details?: Json | null
          project_id?: string | null
          project_name?: string
          submission_id?: string
          delivered_on?: string
          client_name?: string | null
          client_email?: string | null
          client_id_doc?: string | null
          address?: string | null
          items?: string | null
          photo_count?: number
          drive_folder_id?: string | null
          pdf_file_id?: string | null
          files_error?: string | null
          raw?: Json | null
          created_at?: string
        }
        Relationships: []
      }
      integration_runs: {
        Row: {
          key: string
          last_ok_at: string | null
          last_detail: string | null
          last_error_at: string | null
          last_error: string | null
          updated_at: string
        }
        Insert: {
          key: string
          last_ok_at?: string | null
          last_detail?: string | null
          last_error_at?: string | null
          last_error?: string | null
          updated_at?: string
        }
        Update: {
          key?: string
          last_ok_at?: string | null
          last_detail?: string | null
          last_error_at?: string | null
          last_error?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      holidays: {
        Row: {
          date: string
          name: string
          source: string
          status: string
          mandatory_rest: boolean | null
          irrenunciable: boolean | null
          original_date: string | null
          missing_from_source: boolean
          created_at: string
          updated_at: string
          decided_by: string | null
          decided_at: string | null
        }
        Insert: {
          date: string
          name: string
          source?: string
          status?: string
          mandatory_rest?: boolean | null
          irrenunciable?: boolean | null
          original_date?: string | null
          missing_from_source?: boolean
          created_at?: string
          updated_at?: string
          decided_by?: string | null
          decided_at?: string | null
        }
        Update: {
          date?: string
          name?: string
          source?: string
          status?: string
          mandatory_rest?: boolean | null
          irrenunciable?: boolean | null
          original_date?: string | null
          missing_from_source?: boolean
          created_at?: string
          updated_at?: string
          decided_by?: string | null
          decided_at?: string | null
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          key: string
          value: Json
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          key: string
          value: Json
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          key?: string
          value?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      app_notification_reads: {
        Row: {
          notification_id: string
          read_at: string
          user_id: string
        }
        Insert: {
          notification_id: string
          read_at?: string
          user_id: string
        }
        Update: {
          notification_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_notification_reads_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "app_notifications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "app_notification_reads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      app_notification_recipients: {
        Row: { email_sent_at: string | null; notification_id: string; push_sent_at: string | null; read_at: string | null; user_id: string }
        Insert: { email_sent_at?: string | null; notification_id: string; push_sent_at?: string | null; read_at?: string | null; user_id: string }
        Update: { email_sent_at?: string | null; notification_id?: string; push_sent_at?: string | null; read_at?: string | null; user_id?: string }
        Relationships: [
          { foreignKeyName: "app_notification_recipients_notification_id_fkey"; columns: ["notification_id"]; isOneToOne: false; referencedRelation: "app_notifications"; referencedColumns: ["id"] },
          { foreignKeyName: "app_notification_recipients_user_id_fkey"; columns: ["user_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ]
      }
      app_notifications: {
        Row: {
          actor_id: string | null
          actor_name: string | null
          body: string | null
          created_at: string
          dedupe_key: string | null
          href: string | null
          id: string
          kind: string
          module: string | null
          push_sent_at: string | null
          seen_at: string | null
          target_user_ids: string[] | null
          title: string
          type_key: string | null
        }
        Insert: {
          actor_id?: string | null
          actor_name?: string | null
          body?: string | null
          created_at?: string
          dedupe_key?: string | null
          href?: string | null
          id?: string
          kind: string
          module?: string | null
          push_sent_at?: string | null
          seen_at?: string | null
          target_user_ids?: string[] | null
          title: string
          type_key?: string | null
        }
        Update: {
          actor_id?: string | null
          actor_name?: string | null
          body?: string | null
          created_at?: string
          dedupe_key?: string | null
          href?: string | null
          id?: string
          kind?: string
          module?: string | null
          push_sent_at?: string | null
          seen_at?: string | null
          target_user_ids?: string[] | null
          title?: string
          type_key?: string | null
        }
        Relationships: []
      }
      allowed_emails: {
        Row: {
          created_at: string
          email: string
          employee_id: string | null
          contractor_id: string | null
          taller_kinds: string[] | null
          first_name: string | null
          invited_at: string | null
          invited_by: string | null
          last_name: string | null
          modules: string[]
          note: string | null
          role: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          email: string
          employee_id?: string | null
          contractor_id?: string | null
          taller_kinds?: string[] | null
          first_name?: string | null
          invited_at?: string | null
          invited_by?: string | null
          last_name?: string | null
          modules?: string[]
          note?: string | null
          role?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          employee_id?: string | null
          contractor_id?: string | null
          taller_kinds?: string[] | null
          first_name?: string | null
          invited_at?: string | null
          invited_by?: string | null
          last_name?: string | null
          modules?: string[]
          note?: string | null
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      attendance_day_resolutions: {
        Row: {
          arrival_minutes: number | null
          created_at: string
          created_by: string | null
          day: string
          departure_minutes: number | null
          employee_id: string
          note: string | null
        }
        Insert: {
          arrival_minutes?: number | null
          created_at?: string
          created_by?: string | null
          day: string
          departure_minutes?: number | null
          employee_id: string
          note?: string | null
        }
        Update: {
          arrival_minutes?: number | null
          created_at?: string
          created_by?: string | null
          day?: string
          departure_minutes?: number | null
          employee_id?: string
          note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attendance_day_resolutions_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "payroll_employees"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_name_links: {
        Row: {
          created_at: string
          created_by: string | null
          employee_id: string | null
          name_key: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          employee_id?: string | null
          name_key: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          employee_id?: string | null
          name_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_name_links_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "payroll_employees"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_punches: {
        Row: {
          code: string | null
          created_at: string
          created_by: string | null
          dedupe_key: string
          id: string
          kind: string
          location: string | null
          punch_date: string
          punch_minutes: number
          raw_name: string
          source: string
          submission_id: string | null
          employee_id: string | null
          photo_path: string | null
          lat: number | null
          lng: number | null
          accuracy_m: number | null
          project_id: string | null
          at_taller: boolean
          offline: boolean
          review_reason: string | null
          approved_at: string | null
          approved_by: string | null
          punched_by: string | null
        }
        Insert: {
          code?: string | null
          created_at?: string
          created_by?: string | null
          dedupe_key: string
          id?: string
          kind?: string
          location?: string | null
          punch_date: string
          punch_minutes: number
          raw_name: string
          source: string
          submission_id?: string | null
          employee_id?: string | null
          photo_path?: string | null
          lat?: number | null
          lng?: number | null
          accuracy_m?: number | null
          project_id?: string | null
          at_taller?: boolean
          offline?: boolean
          review_reason?: string | null
          approved_at?: string | null
          approved_by?: string | null
          punched_by?: string | null
        }
        Update: {
          code?: string | null
          created_at?: string
          created_by?: string | null
          dedupe_key?: string
          id?: string
          kind?: string
          location?: string | null
          punch_date?: string
          punch_minutes?: number
          raw_name?: string
          source?: string
          submission_id?: string | null
          employee_id?: string | null
          photo_path?: string | null
          lat?: number | null
          lng?: number | null
          accuracy_m?: number | null
          project_id?: string | null
          at_taller?: boolean
          offline?: boolean
          review_reason?: string | null
          approved_at?: string | null
          approved_by?: string | null
          punched_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attendance_punches_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      contractor_ledger_entries: {
        Row: {
          amount_cents: number
          category: string
          client_text: string | null
          contract_id: string | null
          contractor_id: string
          cost_per_mt2_cents: number | null
          created_at: string
          description: string | null
          direction: string
          ebony_absorbs_material: boolean
          entry_date: string
          id: string
          inventory_issue_id: string | null
          loan_id: string | null
          mt2: number | null
          notes: string | null
          project_id: string | null
          updated_at: string
        }
        Insert: {
          amount_cents: number
          category: string
          client_text?: string | null
          contract_id?: string | null
          contractor_id: string
          cost_per_mt2_cents?: number | null
          created_at?: string
          description?: string | null
          direction: string
          ebony_absorbs_material?: boolean
          entry_date: string
          id?: string
          inventory_issue_id?: string | null
          loan_id?: string | null
          mt2?: number | null
          notes?: string | null
          project_id?: string | null
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          category?: string
          client_text?: string | null
          contract_id?: string | null
          contractor_id?: string
          cost_per_mt2_cents?: number | null
          created_at?: string
          description?: string | null
          direction?: string
          ebony_absorbs_material?: boolean
          entry_date?: string
          id?: string
          inventory_issue_id?: string | null
          loan_id?: string | null
          mt2?: number | null
          notes?: string | null
          project_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contractor_ledger_entries_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contractor_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contractor_ledger_entries_contractor_id_fkey"
            columns: ["contractor_id"]
            isOneToOne: false
            referencedRelation: "contractors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contractor_ledger_entries_loan_id_fkey"
            columns: ["loan_id"]
            isOneToOne: false
            referencedRelation: "contractor_loans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contractor_ledger_entries_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      contractor_loans: {
        Row: {
          category: string
          contractor_id: string
          created_at: string
          id: string
          interest_cents: number
          interest_mode: string | null
          interest_rate_pct: number | null
          notes: string | null
          num_installments: number
          payment_method: string
          principal_cents: number
          request_date: string
          start_period_half: number
          start_period_month: number
          start_period_year: number
          status: string
          updated_at: string
        }
        Insert: {
          category: string
          contractor_id: string
          created_at?: string
          id?: string
          interest_cents?: number
          interest_mode?: string | null
          interest_rate_pct?: number | null
          notes?: string | null
          num_installments: number
          payment_method?: string
          principal_cents: number
          request_date: string
          start_period_half: number
          start_period_month: number
          start_period_year: number
          status?: string
          updated_at?: string
        }
        Update: {
          category?: string
          contractor_id?: string
          created_at?: string
          id?: string
          interest_cents?: number
          interest_mode?: string | null
          interest_rate_pct?: number | null
          notes?: string | null
          num_installments?: number
          payment_method?: string
          principal_cents?: number
          request_date?: string
          start_period_half?: number
          start_period_month?: number
          start_period_year?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contractor_loans_contractor_id_fkey"
            columns: ["contractor_id"]
            isOneToOne: false
            referencedRelation: "contractors"
            referencedColumns: ["id"]
          },
        ]
      }
      contractor_pay_lines: {
        Row: {
          amount_cents: number
          contract_id: string | null
          contractor_id: string
          created_at: string
          id: string
          period_id: string
          updated_at: string
        }
        Insert: {
          amount_cents: number
          contract_id?: string | null
          contractor_id: string
          created_at?: string
          id?: string
          period_id: string
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          contract_id?: string | null
          contractor_id?: string
          created_at?: string
          id?: string
          period_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      contractor_pay_periods: {
        Row: {
          created_at: string
          half: number
          id: string
          month: number
          paid_at: string | null
          pay_date: string
          status: string
          updated_at: string
          year: number
        }
        Insert: {
          created_at?: string
          half: number
          id?: string
          month: number
          paid_at?: string | null
          pay_date: string
          status?: string
          updated_at?: string
          year: number
        }
        Update: {
          created_at?: string
          half?: number
          id?: string
          month?: number
          paid_at?: string | null
          pay_date?: string
          status?: string
          updated_at?: string
          year?: number
        }
        Relationships: []
      }
      contractor_pay_results: {
        Row: {
          abonos_cents: number
          cash_cents: number
          contractor_id: string
          deducted_cents: number
          payment_entry_id: string | null
          period_id: string
        }
        Insert: {
          abonos_cents: number
          cash_cents: number
          contractor_id: string
          deducted_cents: number
          payment_entry_id?: string | null
          period_id: string
        }
        Update: {
          abonos_cents?: number
          cash_cents?: number
          contractor_id?: string
          deducted_cents?: number
          payment_entry_id?: string | null
          period_id?: string
        }
        Relationships: []
      }
      contractor_payment_allocations: {
        Row: {
          amount_cents: number
          contract_id: string | null
          contractor_id: string
          created_at: string
          credit_entry_id: string | null
          id: string
          pay_period_id: string | null
          source_entry_id: string
        }
        Insert: {
          amount_cents: number
          contract_id?: string | null
          contractor_id: string
          created_at?: string
          credit_entry_id?: string | null
          id?: string
          pay_period_id?: string | null
          source_entry_id: string
        }
        Update: {
          amount_cents?: number
          contract_id?: string | null
          contractor_id?: string
          created_at?: string
          credit_entry_id?: string | null
          id?: string
          pay_period_id?: string | null
          source_entry_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contractor_payment_allocations_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contractor_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contractor_payment_allocations_credit_entry_id_fkey"
            columns: ["credit_entry_id"]
            isOneToOne: false
            referencedRelation: "contractor_ledger_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contractor_payment_allocations_source_entry_id_fkey"
            columns: ["source_entry_id"]
            isOneToOne: false
            referencedRelation: "contractor_ledger_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      contractor_type_settings: {
        Row: {
          contractor_type: string
          retention_pct: number
          retention_starts_on: string | null
          updated_at: string
        }
        Insert: {
          contractor_type: string
          retention_pct?: number
          retention_starts_on?: string | null
          updated_at?: string
        }
        Update: {
          contractor_type?: string
          retention_pct?: number
          retention_starts_on?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      contractor_contracts: {
        Row: {
          contract_date: string
          contractor_id: string
          created_at: string
          id: string
          name: string
          notes: string | null
          project_id: string
          status: string
          updated_at: string
        }
        Insert: {
          contract_date?: string
          contractor_id: string
          created_at?: string
          id?: string
          name: string
          notes?: string | null
          project_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          contract_date?: string
          contractor_id?: string
          created_at?: string
          id?: string
          name?: string
          notes?: string | null
          project_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contractor_contracts_contractor_id_fkey"
            columns: ["contractor_id"]
            isOneToOne: false
            referencedRelation: "contractors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contractor_contracts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      contractor_helpers: {
        Row: {
          bank_account_number: string | null
          bank_account_type: string | null
          bank_name: string | null
          contractor_id: string
          created_at: string
          id: string
          id_document: string | null
          name: string
          notes: string | null
          phone: string | null
          sort_order: number
          updated_at: string
        }
        Insert: {
          bank_account_number?: string | null
          bank_account_type?: string | null
          bank_name?: string | null
          contractor_id: string
          created_at?: string
          id?: string
          id_document?: string | null
          name: string
          notes?: string | null
          phone?: string | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          bank_account_number?: string | null
          bank_account_type?: string | null
          bank_name?: string | null
          contractor_id?: string
          created_at?: string
          id?: string
          id_document?: string | null
          name?: string
          notes?: string | null
          phone?: string | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contractor_helpers_contractor_id_fkey"
            columns: ["contractor_id"]
            isOneToOne: false
            referencedRelation: "contractors"
            referencedColumns: ["id"]
          },
        ]
      }
      contractor_ledger_entry_items: {
        Row: {
          cantidad: number
          created_at: string
          descripcion: string
          detalle: string | null
          fase: string | null
          id: string
          labor_rate_id: string | null
          ledger_entry_id: string
          precio_unitario_cents: number
          subtotal_cents: number
          unidad: string
        }
        Insert: {
          cantidad: number
          created_at?: string
          descripcion: string
          detalle?: string | null
          fase?: string | null
          id?: string
          labor_rate_id?: string | null
          ledger_entry_id: string
          precio_unitario_cents: number
          subtotal_cents: number
          unidad: string
        }
        Update: {
          cantidad?: number
          created_at?: string
          descripcion?: string
          detalle?: string | null
          fase?: string | null
          id?: string
          labor_rate_id?: string | null
          ledger_entry_id?: string
          precio_unitario_cents?: number
          subtotal_cents?: number
          unidad?: string
        }
        Relationships: [
          {
            foreignKeyName: "contractor_ledger_entry_items_labor_rate_id_fkey"
            columns: ["labor_rate_id"]
            isOneToOne: false
            referencedRelation: "labor_rates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contractor_ledger_entry_items_ledger_entry_id_fkey"
            columns: ["ledger_entry_id"]
            isOneToOne: false
            referencedRelation: "contractor_ledger_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      contractors: {
        Row: {
          address: string | null
          shirt_size: string | null
          bank_account_number: string | null
          bank_account_type: string | null
          bank_name: string | null
          bank_routing_code: string | null
          birth_date: string | null
          contact_info: string | null
          contract_info: string | null
          contractor_type: string
          created_at: string
          email: string | null
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          end_date: string | null
          id: string
          id_document: string | null
          id_document_path: string | null
          id_document_type: string | null
          name: string
          nationality: string | null
          notes: string | null
          phone: string | null
          photo_path: string | null
          sort_order: number
          start_date: string | null
          status: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          shirt_size?: string | null
          bank_account_number?: string | null
          bank_account_type?: string | null
          bank_name?: string | null
          bank_routing_code?: string | null
          birth_date?: string | null
          contact_info?: string | null
          contract_info?: string | null
          contractor_type: string
          created_at?: string
          email?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          end_date?: string | null
          id?: string
          id_document?: string | null
          id_document_path?: string | null
          id_document_type?: string | null
          name: string
          nationality?: string | null
          notes?: string | null
          phone?: string | null
          photo_path?: string | null
          sort_order?: number
          start_date?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          shirt_size?: string | null
          bank_account_number?: string | null
          bank_account_type?: string | null
          bank_name?: string | null
          bank_routing_code?: string | null
          birth_date?: string | null
          contact_info?: string | null
          contract_info?: string | null
          contractor_type?: string
          created_at?: string
          email?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          end_date?: string | null
          id?: string
          id_document?: string | null
          id_document_path?: string | null
          id_document_type?: string | null
          name?: string
          nationality?: string | null
          notes?: string | null
          phone?: string | null
          photo_path?: string | null
          sort_order?: number
          start_date?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      labor_rates: {
        Row: {
          activo: boolean
          contractor_type: string
          created_at: string
          descripcion: string
          fase: string | null
          id: string
          orden: number
          precio_cents: number
          unidad: string
          updated_at: string
        }
        Insert: {
          activo?: boolean
          contractor_type: string
          created_at?: string
          descripcion: string
          fase?: string | null
          id?: string
          orden?: number
          precio_cents: number
          unidad: string
          updated_at?: string
        }
        Update: {
          activo?: boolean
          contractor_type?: string
          created_at?: string
          descripcion?: string
          fase?: string | null
          id?: string
          orden?: number
          precio_cents?: number
          unidad?: string
          updated_at?: string
        }
        Relationships: []
      }
      money_request_codes: {
        Row: {
          attempts: number
          code_hash: string
          created_at: string
          expires_at: string
          id: string
          ip_hash: string | null
          person_id: string | null
          person_kind: string | null
          token_hash: string
          verified_at: string | null
        }
        Insert: {
          attempts?: number
          code_hash: string
          created_at?: string
          expires_at: string
          id?: string
          ip_hash?: string | null
          person_id?: string | null
          person_kind?: string | null
          token_hash: string
          verified_at?: string | null
        }
        Update: {
          attempts?: number
          code_hash?: string
          created_at?: string
          expires_at?: string
          id?: string
          ip_hash?: string | null
          person_id?: string | null
          person_kind?: string | null
          token_hash?: string
          verified_at?: string | null
        }
        Relationships: []
      }
      money_requests: {
        Row: {
          approved_cents: number | null
          approved_installments: number | null
          approved_start: string | null
          approved_total_cents: number | null
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          delivered_at: string | null
          delivered_by: string | null
          installments: number | null
          loan_id: string | null
          reason: string | null
          amount_cents: number | null
          created_at: string
          deduct_cents: number | null
          email: string | null
          first_name: string | null
          form_id: string | null
          id: string
          last_name: string | null
          person_id: string | null
          person_kind: string | null
          raw: Json
          request_type: string | null
          resolved_at: string | null
          resolved_by: string | null
          source: string
          status: string
          submission_id: string
          submitted_at: string | null
        }
        Insert: {
          approved_cents?: number | null
          approved_installments?: number | null
          approved_start?: string | null
          approved_total_cents?: number | null
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          delivered_at?: string | null
          delivered_by?: string | null
          installments?: number | null
          loan_id?: string | null
          reason?: string | null
          amount_cents?: number | null
          created_at?: string
          deduct_cents?: number | null
          email?: string | null
          first_name?: string | null
          form_id?: string | null
          id?: string
          last_name?: string | null
          person_id?: string | null
          person_kind?: string | null
          raw?: Json
          request_type?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          source?: string
          status?: string
          submission_id: string
          submitted_at?: string | null
        }
        Update: {
          approved_cents?: number | null
          approved_installments?: number | null
          approved_start?: string | null
          approved_total_cents?: number | null
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          delivered_at?: string | null
          delivered_by?: string | null
          installments?: number | null
          loan_id?: string | null
          reason?: string | null
          amount_cents?: number | null
          created_at?: string
          deduct_cents?: number | null
          email?: string | null
          first_name?: string | null
          form_id?: string | null
          id?: string
          last_name?: string | null
          person_id?: string | null
          person_kind?: string | null
          raw?: Json
          request_type?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          source?: string
          status?: string
          submission_id?: string
          submitted_at?: string | null
        }
        Relationships: []
      }
      notification_types: {
        Row: { active: boolean; default_push: boolean; description: string; email: boolean; key: string; module: string; sort_order: number; title: string }
        Insert: { active?: boolean; default_push?: boolean; description: string; email?: boolean; key: string; module: string; sort_order?: number; title: string }
        Update: { active?: boolean; default_push?: boolean; description?: string; email?: boolean; key?: string; module?: string; sort_order?: number; title?: string }
        Relationships: []
      }
      notification_settings: {
        Row: {
          days: number[]
          enabled: boolean
          key: string
          recipients: string[] | null
          updated_at: string
          updated_by_name: string | null
        }
        Insert: {
          days?: number[]
          enabled?: boolean
          key: string
          recipients?: string[] | null
          updated_at?: string
          updated_by_name?: string | null
        }
        Update: {
          days?: number[]
          enabled?: boolean
          key?: string
          recipients?: string[] | null
          updated_at?: string
          updated_by_name?: string | null
        }
        Relationships: []
      }
      vacation_leaves: {
        Row: {
          id: string
          employee_id: string
          from_date: string
          to_date: string
          in_opening: boolean
          paid_upfront: boolean
          payout: boolean
          detail: Json
          notes: string | null
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          employee_id: string
          from_date: string
          to_date: string
          in_opening?: boolean
          paid_upfront?: boolean
          payout?: boolean
          detail?: Json
          notes?: string | null
          created_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          employee_id?: string
          from_date?: string
          to_date?: string
          in_opening?: boolean
          paid_upfront?: boolean
          payout?: boolean
          detail?: Json
          notes?: string | null
          created_by?: string | null
          created_at?: string
        }
        Relationships: []
      }
      payroll_employees: {
        Row: {
          address: string | null
          shirt_size: string | null
          bank_account_number: string | null
          bank_account_type: string | null
          bank_name: string | null
          bank_routing_code: string | null
          base_salary_cents: number
          benefits_base_salary_cents: number | null
          benefits_enabled: boolean
          benefits_external_company: string | null
          vacation_opening_cents: number | null
          vacation_opening_from: string | null
          vacation_opening_days: number | null
          categoria: string
          contract_info: string | null
          created_at: string
          email: string | null
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          end_date: string | null
          id: string
          id_document: string | null
          id_document_path: string | null
          id_document_type: string | null
          liquidation_notes: string | null
          name: string
          nationality: string | null
          notes: string | null
          phone: string | null
          photo_path: string | null
          birth_date: string | null
          position: string | null
          sort_order: number
          start_date: string | null
          status: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          shirt_size?: string | null
          bank_account_number?: string | null
          bank_account_type?: string | null
          bank_name?: string | null
          bank_routing_code?: string | null
          base_salary_cents?: number
          benefits_base_salary_cents?: number | null
          benefits_enabled?: boolean
          benefits_external_company?: string | null
          vacation_opening_cents?: number | null
          vacation_opening_from?: string | null
          vacation_opening_days?: number | null
          categoria?: string
          contract_info?: string | null
          created_at?: string
          email?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          end_date?: string | null
          id?: string
          id_document?: string | null
          id_document_path?: string | null
          id_document_type?: string | null
          nationality?: string | null
          photo_path?: string | null
          birth_date?: string | null
          liquidation_notes?: string | null
          name: string
          notes?: string | null
          phone?: string | null
          position?: string | null
          sort_order?: number
          start_date?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          shirt_size?: string | null
          bank_account_number?: string | null
          bank_account_type?: string | null
          bank_name?: string | null
          bank_routing_code?: string | null
          base_salary_cents?: number
          benefits_base_salary_cents?: number | null
          benefits_enabled?: boolean
          benefits_external_company?: string | null
          vacation_opening_cents?: number | null
          vacation_opening_from?: string | null
          vacation_opening_days?: number | null
          categoria?: string
          contract_info?: string | null
          created_at?: string
          email?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          end_date?: string | null
          id?: string
          id_document?: string | null
          id_document_path?: string | null
          id_document_type?: string | null
          nationality?: string | null
          photo_path?: string | null
          birth_date?: string | null
          liquidation_notes?: string | null
          name?: string
          notes?: string | null
          phone?: string | null
          position?: string | null
          sort_order?: number
          start_date?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      payroll_entries: {
        Row: {
          base_pay_cents: number
          bonus_cents: number
          created_at: string
          decimo_paid_cents: number
          dias_descontados: number
          dias_descontados_cents: number
          vacation_days: number
          vacation_days_cents: number
          vacation_paid_days: number
          dias_libres_cents: number
          employee_id: string
          extra_days: number
          extra_days_cents: number
          extra_hours: number
          extra_hours_cents: number
          horas_descontadas: number
          horas_descontadas_cents: number
          id: string
          notes: string | null
          other_deduction_cents: number
          paid: boolean
          paid_at: string | null
          payment_method: string
          period_half: number
          period_month: number
          period_year: number
          prima_antiguedad_paid_cents: number
          updated_at: string
          vacation_paid_cents: number
          viaticos_cents: number
        }
        Insert: {
          base_pay_cents?: number
          bonus_cents?: number
          created_at?: string
          decimo_paid_cents?: number
          dias_descontados?: number
          dias_descontados_cents?: number
          vacation_days?: number
          vacation_days_cents?: number
          vacation_paid_days?: number
          dias_libres_cents?: number
          employee_id: string
          extra_days?: number
          extra_days_cents?: number
          extra_hours?: number
          extra_hours_cents?: number
          horas_descontadas?: number
          horas_descontadas_cents?: number
          id?: string
          notes?: string | null
          other_deduction_cents?: number
          paid?: boolean
          paid_at?: string | null
          payment_method?: string
          period_half?: number
          period_month: number
          period_year: number
          prima_antiguedad_paid_cents?: number
          updated_at?: string
          vacation_paid_cents?: number
          viaticos_cents?: number
        }
        Update: {
          base_pay_cents?: number
          bonus_cents?: number
          created_at?: string
          decimo_paid_cents?: number
          dias_descontados?: number
          dias_descontados_cents?: number
          vacation_days?: number
          vacation_days_cents?: number
          vacation_paid_days?: number
          dias_libres_cents?: number
          employee_id?: string
          extra_days?: number
          extra_days_cents?: number
          extra_hours?: number
          extra_hours_cents?: number
          horas_descontadas?: number
          horas_descontadas_cents?: number
          id?: string
          notes?: string | null
          other_deduction_cents?: number
          paid?: boolean
          paid_at?: string | null
          payment_method?: string
          period_half?: number
          period_month?: number
          period_year?: number
          prima_antiguedad_paid_cents?: number
          updated_at?: string
          vacation_paid_cents?: number
          viaticos_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "payroll_entries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "payroll_employees"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_indrive_rides: {
        Row: {
          amount_cents: number
          charge: boolean
          created_at: string
          debt_ledger_id: string | null
          employee_id: string
          id: string
          notes: string | null
          payment_ledger_id: string | null
          ride_date: string
          updated_at: string
        }
        Insert: {
          amount_cents: number
          charge?: boolean
          created_at?: string
          debt_ledger_id?: string | null
          employee_id: string
          id?: string
          notes?: string | null
          payment_ledger_id?: string | null
          ride_date: string
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          charge?: boolean
          created_at?: string
          debt_ledger_id?: string | null
          employee_id?: string
          id?: string
          notes?: string | null
          payment_ledger_id?: string | null
          ride_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_indrive_rides_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "payroll_employees"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_ledger_entries: {
        Row: {
          amount_cents: number
          category: string
          created_at: string
          direction: string
          employee_id: string
          entry_date: string
          id: string
          loan_id: string | null
          notes: string | null
          payroll_entry_id: string | null
          updated_at: string
        }
        Insert: {
          amount_cents: number
          category?: string
          created_at?: string
          direction: string
          employee_id: string
          entry_date: string
          id?: string
          loan_id?: string | null
          notes?: string | null
          payroll_entry_id?: string | null
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          category?: string
          created_at?: string
          direction?: string
          employee_id?: string
          entry_date?: string
          id?: string
          loan_id?: string | null
          notes?: string | null
          payroll_entry_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_ledger_entries_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "payroll_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_ledger_entries_loan_id_fkey"
            columns: ["loan_id"]
            isOneToOne: false
            referencedRelation: "payroll_loans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_ledger_entries_payroll_entry_id_fkey"
            columns: ["payroll_entry_id"]
            isOneToOne: false
            referencedRelation: "payroll_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_loans: {
        Row: {
          category: string
          created_at: string
          employee_id: string
          id: string
          interest_cents: number
          interest_mode: string | null
          interest_rate_pct: number | null
          notes: string | null
          num_installments: number
          payment_method: string
          principal_cents: number
          request_date: string
          start_period_half: number
          start_period_month: number
          start_period_year: number
          status: string
          updated_at: string
        }
        Insert: {
          category: string
          created_at?: string
          employee_id: string
          id?: string
          interest_cents?: number
          interest_mode?: string | null
          interest_rate_pct?: number | null
          notes?: string | null
          num_installments?: number
          payment_method?: string
          principal_cents: number
          request_date: string
          start_period_half?: number
          start_period_month: number
          start_period_year: number
          status?: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          employee_id?: string
          id?: string
          interest_cents?: number
          interest_mode?: string | null
          interest_rate_pct?: number | null
          notes?: string | null
          num_installments?: number
          payment_method?: string
          principal_cents?: number
          request_date?: string
          start_period_half?: number
          start_period_month?: number
          start_period_year?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_loans_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "payroll_employees"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_positions: {
        Row: {
          active: boolean
          created_at: string
          id: string
          name: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      payroll_salary_changes: {
        Row: {
          benefits_base_salary_cents: number | null
          created_at: string
          effective_half: number
          effective_month: number
          effective_year: number
          employee_id: string
          id: string
          monthly_salary_cents: number
          notes: string | null
          updated_at: string
        }
        Insert: {
          benefits_base_salary_cents?: number | null
          created_at?: string
          effective_half?: number
          effective_month: number
          effective_year: number
          employee_id: string
          id?: string
          monthly_salary_cents: number
          notes?: string | null
          updated_at?: string
        }
        Update: {
          benefits_base_salary_cents?: number | null
          created_at?: string
          effective_half?: number
          effective_month?: number
          effective_year?: number
          employee_id?: string
          id?: string
          monthly_salary_cents?: number
          notes?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_salary_changes_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "payroll_employees"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          updated_at: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          updated_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string
          full_name: string | null
          id: string
          last_sign_in_at: string | null
          modules: string[]
          role: string
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email: string
          full_name?: string | null
          id: string
          last_sign_in_at?: string | null
          modules?: string[]
          role?: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          last_sign_in_at?: string | null
          modules?: string[]
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      project_assignments: {
        Row: {
          assigned_mt2: number | null
          contractor_id: string
          created_at: string
          end_date: string | null
          id: string
          notes: string | null
          project_id: string
          start_date: string | null
          updated_at: string
        }
        Insert: {
          assigned_mt2?: number | null
          contractor_id: string
          created_at?: string
          end_date?: string | null
          id?: string
          notes?: string | null
          project_id: string
          start_date?: string | null
          updated_at?: string
        }
        Update: {
          assigned_mt2?: number | null
          contractor_id?: string
          created_at?: string
          end_date?: string | null
          id?: string
          notes?: string | null
          project_id?: string
          start_date?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_assignments_contractor_id_fkey"
            columns: ["contractor_id"]
            isOneToOne: false
            referencedRelation: "contractors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_assignments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          client_name: string | null
          created_at: string
          furniture_type: string | null
          id: string
          location: string | null
          building: string | null
          unit: string | null
          material_color: string | null
          name: string
          notes: string | null
          payment_terms: string | null
          scope: string | null
          specs: string | null
          status: string
          total_mt2: number | null
          updated_at: string
          designer_id: string | null
          client_id: string | null
          drive_folder_id: string | null
        }
        Insert: {
          client_name?: string | null
          created_at?: string
          furniture_type?: string | null
          id?: string
          location?: string | null
          building?: string | null
          unit?: string | null
          material_color?: string | null
          name: string
          notes?: string | null
          payment_terms?: string | null
          scope?: string | null
          specs?: string | null
          status?: string
          total_mt2?: number | null
          updated_at?: string
          designer_id?: string | null
          client_id?: string | null
          drive_folder_id?: string | null
        }
        Update: {
          client_name?: string | null
          created_at?: string
          furniture_type?: string | null
          id?: string
          location?: string | null
          building?: string | null
          unit?: string | null
          material_color?: string | null
          name?: string
          notes?: string | null
          payment_terms?: string | null
          scope?: string | null
          specs?: string | null
          status?: string
          total_mt2?: number | null
          updated_at?: string
          designer_id?: string | null
          client_id?: string | null
          drive_folder_id?: string | null
        }
        Relationships: []
      }
      quote_catalog_items: {
        Row: {
          active: boolean
          category: string
          code: string
          created_at: string
          finish: string | null
          id: string
          name: string
          price: number
          shape: string
          sort_order: number
          unit: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          category: string
          code: string
          created_at?: string
          finish?: string | null
          id?: string
          name: string
          price: number
          shape?: string
          sort_order?: number
          unit: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          category?: string
          code?: string
          created_at?: string
          finish?: string | null
          id?: string
          name?: string
          price?: number
          shape?: string
          sort_order?: number
          unit?: string
          updated_at?: string
        }
        Relationships: []
      }
      quote_cost_inputs: {
        Row: {
          key: string
          kind: string
          label: string
          sort_order: number
          unit: string
          updated_at: string
          value: number
        }
        Insert: {
          key: string
          kind: string
          label: string
          sort_order?: number
          unit: string
          updated_at?: string
          value: number
        }
        Update: {
          key?: string
          kind?: string
          label?: string
          sort_order?: number
          unit?: string
          updated_at?: string
          value?: number
        }
        Relationships: []
      }
      quote_item_recipes: {
        Row: {
          base_m2: number
          edge_key: string
          edge_ml: number
          fixed: number
          fixed_label: string | null
          hardware_base: string
          hardware_pct: number
          item_id: string
          labor: number
          paint: Json
          sheet_key: string
          updated_at: string
          usable_m2: number
        }
        Insert: {
          base_m2?: number
          edge_key: string
          edge_ml?: number
          fixed?: number
          fixed_label?: string | null
          hardware_base?: string
          hardware_pct?: number
          item_id: string
          labor?: number
          paint?: Json
          sheet_key: string
          updated_at?: string
          usable_m2?: number
        }
        Update: {
          base_m2?: number
          edge_key?: string
          edge_ml?: number
          fixed?: number
          fixed_label?: string | null
          hardware_base?: string
          hardware_pct?: number
          item_id?: string
          labor?: number
          paint?: Json
          sheet_key?: string
          updated_at?: string
          usable_m2?: number
        }
        Relationships: [
          {
            foreignKeyName: "quote_item_recipes_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: true
            referencedRelation: "quote_catalog_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_item_recipes_sheet_key_fkey"
            columns: ["sheet_key"]
            isOneToOne: false
            referencedRelation: "quote_cost_inputs"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "quote_item_recipes_edge_key_fkey"
            columns: ["edge_key"]
            isOneToOne: false
            referencedRelation: "quote_cost_inputs"
            referencedColumns: ["key"]
          },
        ]
      }
      quote_lines: {
        Row: {
          category: string
          created_at: string
          finish: string | null
          height: number
          host_line_id: string | null
          id: string
          item_id: string | null
          mode: string
          name: string
          pieces: number
          pos_x: number | null
          pos_y: number | null
          price_overridden: boolean
          qty: number
          section_id: string
          shape: string
          sort_order: number
          unit: string
          unit_price: number
          updated_at: string
          wall: string | null
          width: number
          gola_ml: number
          gola_price: number
        }
        Insert: {
          category: string
          created_at?: string
          finish?: string | null
          height?: number
          host_line_id?: string | null
          id?: string
          item_id?: string | null
          mode?: string
          name?: string
          pieces?: number
          pos_x?: number | null
          pos_y?: number | null
          price_overridden?: boolean
          qty?: number
          section_id: string
          shape?: string
          sort_order?: number
          unit: string
          unit_price?: number
          updated_at?: string
          wall?: string | null
          width?: number
          gola_ml?: number
          gola_price?: number
        }
        Update: {
          category?: string
          created_at?: string
          finish?: string | null
          height?: number
          host_line_id?: string | null
          id?: string
          item_id?: string | null
          mode?: string
          name?: string
          pieces?: number
          pos_x?: number | null
          pos_y?: number | null
          price_overridden?: boolean
          qty?: number
          section_id?: string
          shape?: string
          sort_order?: number
          unit?: string
          unit_price?: number
          updated_at?: string
          wall?: string | null
          width?: number
          gola_ml?: number
          gola_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "quote_lines_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "quote_sections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_lines_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "quote_catalog_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_lines_host_line_id_fkey"
            columns: ["host_line_id"]
            isOneToOne: false
            referencedRelation: "quote_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_section_images: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          path: string
          section_id: string
          sort_order: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          path: string
          section_id: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          path?: string
          section_id?: string
          sort_order?: number
        }
        Relationships: []
      }
      quote_sections: {
        Row: {
          discount_type: string
          discount_value: number
          no_commission: boolean
          ccf_pct: number
          commission_pct: number
          corner_at: number | null
          created_at: string
          description: string
          design_3d: number
          extra_labor: number
          freight: number
          id: string
          kind: string
          location: string
          name: string
          qty: number
          price_mode: string
          direct_price: number
          quote_id: string
          sort_order: number
          sub_margin_pct: number
          updated_at: string
          util_pct: number
          wall_shape: string
          waste_pct: number
          waste_sheet_price: number
          waste_sheets: number
        }
        Insert: {
          discount_type?: string
          discount_value?: number
          no_commission?: boolean
          ccf_pct?: number
          commission_pct?: number
          corner_at?: number | null
          created_at?: string
          description?: string
          design_3d?: number
          extra_labor?: number
          freight?: number
          id?: string
          kind?: string
          location?: string
          name?: string
          qty?: number
          price_mode?: string
          direct_price?: number
          quote_id: string
          sort_order?: number
          sub_margin_pct?: number
          updated_at?: string
          util_pct?: number
          wall_shape?: string
          waste_pct?: number
          waste_sheet_price?: number
          waste_sheets?: number
        }
        Update: {
          discount_type?: string
          discount_value?: number
          no_commission?: boolean
          ccf_pct?: number
          commission_pct?: number
          corner_at?: number | null
          created_at?: string
          description?: string
          design_3d?: number
          extra_labor?: number
          freight?: number
          id?: string
          kind?: string
          location?: string
          name?: string
          qty?: number
          price_mode?: string
          direct_price?: number
          quote_id?: string
          sort_order?: number
          sub_margin_pct?: number
          updated_at?: string
          util_pct?: number
          wall_shape?: string
          waste_pct?: number
          waste_sheet_price?: number
          waste_sheets?: number
        }
        Relationships: [
          {
            foreignKeyName: "quote_sections_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quotes: {
        Row: {
          commission_pct: number
          ccf_pct: number
          client_name: string
          created_at: string
          created_by: string | null
          delivery_days: number
          designer_name: string
          discount_type: string
          discount_value: number
          id: string
          itbms_pct: number
          lang: string
          notes: string
          number: string
          pdf_detail: string
          project_id: string | null
          project_name: string
          quote_date: string
          status: string
          total: number
          updated_at: string
          opportunity_id: string | null
          base_number: number | null
          version: number
          designer_id: string | null
          designer_contact_id: string | null
          client_id: string | null
          valid_days: number
          sent_on: string | null
          closed_on: string | null
          follow_up_on: string | null
          terms: Json | null
        }
        Insert: {
          commission_pct?: number
          ccf_pct?: number
          client_name?: string
          created_at?: string
          created_by?: string | null
          delivery_days?: number
          designer_name?: string
          discount_type?: string
          discount_value?: number
          id?: string
          itbms_pct?: number
          lang?: string
          notes?: string
          number?: string
          pdf_detail?: string
          project_id?: string | null
          project_name?: string
          quote_date?: string
          status?: string
          total?: number
          updated_at?: string
          opportunity_id?: string | null
          base_number?: number | null
          version?: number
          designer_id?: string | null
          designer_contact_id?: string | null
          client_id?: string | null
          valid_days?: number
          sent_on?: string | null
          closed_on?: string | null
          follow_up_on?: string | null
          terms?: Json | null
        }
        Update: {
          commission_pct?: number
          ccf_pct?: number
          client_name?: string
          created_at?: string
          created_by?: string | null
          delivery_days?: number
          designer_name?: string
          discount_type?: string
          discount_value?: number
          id?: string
          itbms_pct?: number
          lang?: string
          notes?: string
          number?: string
          pdf_detail?: string
          project_id?: string | null
          project_name?: string
          quote_date?: string
          status?: string
          total?: number
          updated_at?: string
          opportunity_id?: string | null
          base_number?: number | null
          version?: number
          designer_id?: string | null
          designer_contact_id?: string | null
          client_id?: string | null
          valid_days?: number
          sent_on?: string | null
          closed_on?: string | null
          follow_up_on?: string | null
          terms?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "quotes_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_intake: {
        Row: {
          address: string | null
          work_kind: string | null
          shirt_size: string | null
          id_document_path: string | null
          photo_path: string | null
          rules_path: string | null
          rules_version: number | null
          bank_account_number: string | null
          bank_account_type: string | null
          bank_name: string | null
          birth_date: string | null
          created_at: string
          email: string | null
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          emergency_contact_relation: string | null
          id_number: string | null
          id_document_type: string | null
          nationality: string | null
          first_name: string | null
          form_id: string | null
          id: string
          id_document_url: string | null
          last_name: string | null
          person_id: string | null
          person_kind: string | null
          phone: string | null
          raw: Json
          resolved_at: string | null
          resolved_by: string | null
          source: string
          status: string
          submission_id: string
          submitted_at: string | null
        }
        Insert: {
          address?: string | null
          work_kind?: string | null
          shirt_size?: string | null
          id_document_path?: string | null
          photo_path?: string | null
          rules_path?: string | null
          rules_version?: number | null
          bank_account_number?: string | null
          bank_account_type?: string | null
          bank_name?: string | null
          birth_date?: string | null
          created_at?: string
          email?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          emergency_contact_relation?: string | null
          id_number?: string | null
          id_document_type?: string | null
          nationality?: string | null
          first_name?: string | null
          form_id?: string | null
          id?: string
          id_document_url?: string | null
          last_name?: string | null
          person_id?: string | null
          person_kind?: string | null
          phone?: string | null
          raw?: Json
          resolved_at?: string | null
          resolved_by?: string | null
          source?: string
          status?: string
          submission_id: string
          submitted_at?: string | null
        }
        Update: {
          address?: string | null
          work_kind?: string | null
          shirt_size?: string | null
          id_document_path?: string | null
          photo_path?: string | null
          rules_path?: string | null
          rules_version?: number | null
          bank_account_number?: string | null
          bank_account_type?: string | null
          bank_name?: string | null
          birth_date?: string | null
          created_at?: string
          email?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          emergency_contact_relation?: string | null
          id_number?: string | null
          id_document_type?: string | null
          nationality?: string | null
          first_name?: string | null
          form_id?: string | null
          id?: string
          id_document_url?: string | null
          last_name?: string | null
          person_id?: string | null
          person_kind?: string | null
          phone?: string | null
          raw?: Json
          resolved_at?: string | null
          resolved_by?: string | null
          source?: string
          status?: string
          submission_id?: string
          submitted_at?: string | null
        }
        Relationships: []
      }
      inventory_adjustments: {
        Row: {
          adjusted_on: string
          created_at: string
          created_by: string | null
          created_by_name: string | null
          id: string
          notes: string | null
          reason: string
        }
        Insert: {
          adjusted_on?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          notes?: string | null
          reason: string
        }
        Update: {
          adjusted_on?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          notes?: string | null
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_adjustments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      insurance_tasks: {
        Row: {
          contractor_id: string | null
          created_at: string
          done_at: string | null
          done_by: string | null
          employee_id: string | null
          id: string
          kind: string
          outcome: string | null
          person_id: string | null
        }
        Insert: never
        Update: never
        Relationships: [
          {
            foreignKeyName: "insurance_tasks_contractor_id_fkey"
            columns: ["contractor_id"]
            isOneToOne: false
            referencedRelation: "contractors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "insurance_tasks_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "payroll_employees"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_adjustment_requests: {
        Row: {
          adjustment_id: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          id: string
          lines: Json
          notes: string
          reason: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      inventory_categories: {
        Row: {
          id: string
          name: string
          sort_order: number
        }
        Insert: {
          id?: string
          name: string
          sort_order?: number
        }
        Update: {
          id?: string
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      inventory_costs: {
        Row: {
          purchase_line_id: string | null
          unit_cost_cents: number
          updated_at: string
          variant_id: string
        }
        Insert: {
          purchase_line_id?: string | null
          unit_cost_cents: number
          updated_at?: string
          variant_id: string
        }
        Update: {
          purchase_line_id?: string | null
          unit_cost_cents?: number
          updated_at?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_costs_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: true
            referencedRelation: "inventory_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_container_returns: {
        Row: {
          created_at: string
          created_by: string | null
          created_by_name: string | null
          movement_id: string
          returned_on: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          movement_id: string
          returned_on?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          movement_id?: string
          returned_on?: string
        }
        Relationships: []
      }
      inventory_tool_loans: {
        Row: {
          created_at: string
          created_by: string | null
          created_by_name: string | null
          due_on: string | null
          id: string
          lent_on: string
          notes: string | null
          project_id: string | null
          recipient_contractor_id: string | null
          recipient_employee_id: string | null
          return_condition: string | null
          return_notes: string | null
          returned_by_name: string | null
          returned_on: string | null
          tool_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          due_on?: string | null
          id?: string
          lent_on?: string
          notes?: string | null
          project_id?: string | null
          recipient_contractor_id?: string | null
          recipient_employee_id?: string | null
          return_condition?: string | null
          return_notes?: string | null
          returned_by_name?: string | null
          returned_on?: string | null
          tool_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          due_on?: string | null
          id?: string
          lent_on?: string
          notes?: string | null
          project_id?: string | null
          recipient_contractor_id?: string | null
          recipient_employee_id?: string | null
          return_condition?: string | null
          return_notes?: string | null
          returned_by_name?: string | null
          returned_on?: string | null
          tool_id?: string
        }
        Relationships: []
      }
      client_contacts: {
        Row: { id: string; client_id: string; name: string; role: string | null; phone: string | null; email: string | null; sort_order: number; created_at: string }
        Insert: { id?: string; client_id: string; name: string; role?: string | null; phone?: string | null; email?: string | null; sort_order?: number; created_at?: string }
        Update: { id?: string; client_id?: string; name?: string; role?: string | null; phone?: string | null; email?: string | null; sort_order?: number; created_at?: string }
        Relationships: [
          { foreignKeyName: "client_contacts_client_id_fkey"; columns: ["client_id"]; isOneToOne: false; referencedRelation: "clients"; referencedColumns: ["id"] },
        ]
      }
      clients: {
        Row: {
          active: boolean
          company: string | null
          created_at: string
          created_by: string | null
          email: string | null
          id: string
          kind: string
          name: string
          notes: string | null
          phone: string | null
          updated_at: string
          whatsapp: string | null
          alegra_contact_id: string | null
        }
        Insert: {
          alegra_contact_id?: string | null
          active?: boolean
          company?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          kind: string
          name: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          alegra_contact_id?: string | null
          active?: boolean
          company?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          kind?: string
          name?: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: []
      }
      calendar_events: {
        Row: { kind: string; ref_id: string; calendar_id: string; google_event_id: string; fingerprint: string; updated_at: string }
        Insert: { kind: string; ref_id: string; calendar_id: string; google_event_id: string; fingerprint: string; updated_at?: string }
        Update: { kind?: string; ref_id?: string; calendar_id?: string; google_event_id?: string; fingerprint?: string; updated_at?: string }
        Relationships: []
      }
      sales_requests: {
        Row: { id: string; gmail_message_id: string; gmail_thread_id: string | null; gmail_link: string | null; received_at: string | null; from_name: string | null; from_email: string | null; phone: string | null; sender_kind: string; firm: string | null; what: string | null; location: string | null; building: string | null; unit: string | null; summary: string | null; attachments: string | null; matched_client_id: string | null; status: string; discard_reason: string | null; opportunity_id: string | null; created_by: string | null; created_at: string; handled_by: string | null; handled_at: string | null; files: Json }
        Insert: { id?: string; gmail_message_id: string; gmail_thread_id?: string | null; gmail_link?: string | null; received_at?: string | null; from_name?: string | null; from_email?: string | null; phone?: string | null; sender_kind?: string; firm?: string | null; what?: string | null; location?: string | null; building?: string | null; unit?: string | null; summary?: string | null; attachments?: string | null; matched_client_id?: string | null; status?: string; discard_reason?: string | null; opportunity_id?: string | null; created_by?: string | null; created_at?: string; handled_by?: string | null; handled_at?: string | null; files?: Json }
        Update: { id?: string; gmail_message_id?: string; gmail_thread_id?: string | null; gmail_link?: string | null; received_at?: string | null; from_name?: string | null; from_email?: string | null; phone?: string | null; sender_kind?: string; firm?: string | null; what?: string | null; location?: string | null; building?: string | null; unit?: string | null; summary?: string | null; attachments?: string | null; matched_client_id?: string | null; status?: string; discard_reason?: string | null; opportunity_id?: string | null; created_by?: string | null; created_at?: string; handled_by?: string | null; handled_at?: string | null; files?: Json }
        Relationships: []
      }
      sales_opportunities: {
        Row: {
          designer_employee_ids: string[]
          amount: number | null
          client_id: string | null
          closed_on: string | null
          created_at: string
          created_by: string | null
          designer_id: string | null
          designer_contact_id: string | null
          drive_folder_id: string | null
          drive_folder_url: string | null
          due_on: string | null
          id: string
          building: string | null
          location: string | null
          unit: string | null
          lost_note: string | null
          lost_reason: string | null
          next_follow_up: string | null
          notes: string | null
          owner_id: string | null
          owner_name: string | null
          project_id: string | null
          received_on: string
          sent_on: string | null
          stage: string
          stage_changed_at: string
          title: string
          updated_at: string
        }
        Insert: {
          designer_employee_ids?: string[]
          amount?: number | null
          client_id?: string | null
          closed_on?: string | null
          created_at?: string
          created_by?: string | null
          designer_id?: string | null
          designer_contact_id?: string | null
          drive_folder_id?: string | null
          drive_folder_url?: string | null
          due_on?: string | null
          id?: string
          building?: string | null
          location?: string | null
          unit?: string | null
          lost_note?: string | null
          lost_reason?: string | null
          next_follow_up?: string | null
          notes?: string | null
          owner_id?: string | null
          owner_name?: string | null
          project_id?: string | null
          received_on?: string
          sent_on?: string | null
          stage?: string
          stage_changed_at?: string
          title?: string
          updated_at?: string
        }
        Update: {
          designer_employee_ids?: string[]
          amount?: number | null
          client_id?: string | null
          closed_on?: string | null
          created_at?: string
          created_by?: string | null
          designer_id?: string | null
          designer_contact_id?: string | null
          drive_folder_id?: string | null
          drive_folder_url?: string | null
          due_on?: string | null
          id?: string
          building?: string | null
          location?: string | null
          unit?: string | null
          lost_note?: string | null
          lost_reason?: string | null
          next_follow_up?: string | null
          notes?: string | null
          owner_id?: string | null
          owner_name?: string | null
          project_id?: string | null
          received_on?: string
          sent_on?: string | null
          stage?: string
          stage_changed_at?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      sales_opportunity_notes: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          created_by_name: string | null
          id: string
          opportunity_id: string
        }
        Insert: {
          body: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          opportunity_id: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          opportunity_id?: string
        }
        Relationships: []
      }
      inventory_tools: {
        Row: {
          active: boolean
          brand: string | null
          category: string
          created_at: string
          id: string
          name: string
          notes: string | null
          number: number | null
          photo_path: string | null
          status: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          brand?: string | null
          category?: string
          created_at?: string
          id?: string
          name: string
          notes?: string | null
          number?: number | null
          photo_path?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          brand?: string | null
          category?: string
          created_at?: string
          id?: string
          name?: string
          notes?: string | null
          number?: number | null
          photo_path?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      inventory_issues: {
        Row: {
          created_at: string
          created_by: string | null
          created_by_name: string | null
          id: string
          internal_use: string | null
          issued_on: string
          notes: string | null
          project_id: string | null
          recipient_contractor_id: string | null
          recipient_employee_id: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          internal_use?: string | null
          issued_on?: string
          notes?: string | null
          project_id?: string | null
          recipient_contractor_id?: string | null
          recipient_employee_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          internal_use?: string | null
          issued_on?: string
          notes?: string | null
          project_id?: string | null
          recipient_contractor_id?: string | null
          recipient_employee_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_issues_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_issues_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_issues_recipient_contractor_id_fkey"
            columns: ["recipient_contractor_id"]
            isOneToOne: false
            referencedRelation: "contractors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_issues_recipient_employee_id_fkey"
            columns: ["recipient_employee_id"]
            isOneToOne: false
            referencedRelation: "payroll_employees"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_item_suppliers: {
        Row: {
          is_primary: boolean
          item_id: string
          notes: string | null
          pack_label: string | null
          pack_qty: number | null
          supplier_id: string
          supplier_ref: string | null
        }
        Insert: {
          is_primary?: boolean
          item_id: string
          notes?: string | null
          pack_label?: string | null
          pack_qty?: number | null
          supplier_id: string
          supplier_ref?: string | null
        }
        Update: {
          is_primary?: boolean
          item_id?: string
          notes?: string | null
          pack_label?: string | null
          pack_qty?: number | null
          supplier_id?: string
          supplier_ref?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_item_suppliers_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_item_suppliers_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_items: {
        Row: {
          active: boolean
          allows_decimals: boolean
          category_id: string | null
          created_at: string
          id: string
          jotform_pid: string | null
          kind: string
          name: string
          notes: string | null
          photo_path: string | null
          unit: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          allows_decimals?: boolean
          category_id?: string | null
          created_at?: string
          id?: string
          jotform_pid?: string | null
          kind?: string
          name: string
          notes?: string | null
          photo_path?: string | null
          unit?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          allows_decimals?: boolean
          category_id?: string | null
          created_at?: string
          id?: string
          jotform_pid?: string | null
          kind?: string
          name?: string
          notes?: string | null
          photo_path?: string | null
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "inventory_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_movements: {
        Row: {
          adjustment_id: string | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          id: string
          issue_id: string | null
          kind: string
          moved_on: string
          purchase_line_id: string | null
          qty: number
          stock_after: number
          variant_id: string
        }
        Insert: {
          adjustment_id?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          issue_id?: string | null
          kind: string
          moved_on?: string
          purchase_line_id?: string | null
          qty: number
          stock_after?: number
          variant_id: string
        }
        Update: {
          adjustment_id?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          issue_id?: string | null
          kind?: string
          moved_on?: string
          purchase_line_id?: string | null
          qty?: number
          stock_after?: number
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_movements_adjustment_id_fkey"
            columns: ["adjustment_id"]
            isOneToOne: false
            referencedRelation: "inventory_adjustments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_issue_id_fkey"
            columns: ["issue_id"]
            isOneToOne: false
            referencedRelation: "inventory_issues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_purchase_line_id_fkey"
            columns: ["purchase_line_id"]
            isOneToOne: false
            referencedRelation: "purchase_order_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "inventory_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_variants: {
        Row: {
          active: boolean
          created_at: string
          id: string
          item_id: string
          label: string
          min_qty: number | null
          pack_label: string | null
          pack_qty: number | null
          reorder_qty: number | null
          sort_order: number
          stock_qty: number
          updated_at: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          item_id: string
          label?: string
          min_qty?: number | null
          pack_label?: string | null
          pack_qty?: number | null
          reorder_qty?: number | null
          sort_order?: number
          stock_qty?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          item_id?: string
          label?: string
          min_qty?: number | null
          pack_label?: string | null
          pack_qty?: number | null
          reorder_qty?: number | null
          sort_order?: number
          stock_qty?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_variants_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_order_line_costs: {
        Row: {
          line_id: string
          total_cents: number
          updated_at: string
        }
        Insert: {
          line_id: string
          total_cents: number
          updated_at?: string
        }
        Update: {
          line_id?: string
          total_cents?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_order_line_costs_line_id_fkey"
            columns: ["line_id"]
            isOneToOne: true
            referencedRelation: "purchase_order_lines"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_order_lines: {
        Row: {
          description: string
          id: string
          order_id: string
          qty: number
          received_qty: number
          sort_order: number
          unit: string | null
          variant_id: string | null
        }
        Insert: {
          description?: string
          id?: string
          order_id: string
          qty: number
          received_qty?: number
          sort_order?: number
          unit?: string | null
          variant_id?: string | null
        }
        Update: {
          description?: string
          id?: string
          order_id?: string
          qty?: number
          received_qty?: number
          sort_order?: number
          unit?: string | null
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "purchase_order_lines_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_lines_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "inventory_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          created_at: string
          created_by: string | null
          created_by_name: string | null
          delivery: string | null
          id: string
          invoice_ref: string | null
          notes: string | null
          ordered_on: string
          status: string
          supplier_id: string
          updated_at: string
        }
        Insert: {
          delivery?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          invoice_ref?: string | null
          notes?: string | null
          ordered_on?: string
          status?: string
          supplier_id: string
          updated_at?: string
        }
        Update: {
          delivery?: string | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          invoice_ref?: string | null
          notes?: string | null
          ordered_on?: string
          status?: string
          supplier_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_request_costs: {
        Row: {
          request_id: string
          unit_cost_cents: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          request_id: string
          unit_cost_cents: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          request_id?: string
          unit_cost_cents?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "purchase_request_costs_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "purchase_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_requests: {
        Row: {
          supplier_id: string | null
          for_project: boolean
          photo_path: string | null
          attachment_path: string | null
          attachment_name: string | null
          auto: boolean
          created_at: string
          created_by: string | null
          created_by_name: string | null
          description: string
          id: string
          order_line_id: string | null
          project_id: string | null
          qty: number
          reason: string | null
          status: string
          unit: string | null
          updated_at: string
          variant_id: string | null
        }
        Insert: {
          supplier_id?: string | null
          for_project?: boolean
          photo_path?: string | null
          attachment_path?: string | null
          attachment_name?: string | null
          auto?: boolean
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          description?: string
          id?: string
          order_line_id?: string | null
          project_id?: string | null
          qty: number
          reason?: string | null
          status?: string
          unit?: string | null
          updated_at?: string
          variant_id?: string | null
        }
        Update: {
          supplier_id?: string | null
          for_project?: boolean
          photo_path?: string | null
          attachment_path?: string | null
          attachment_name?: string | null
          auto?: boolean
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          description?: string
          id?: string
          order_line_id?: string | null
          project_id?: string | null
          qty?: number
          reason?: string | null
          status?: string
          unit?: string | null
          updated_at?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "purchase_requests_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_requests_order_line_id_fkey"
            columns: ["order_line_id"]
            isOneToOne: false
            referencedRelation: "purchase_order_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_requests_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_requests_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "inventory_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      inspections: {
        Row: {
          created_at: string
          created_by: string | null
          created_by_name: string | null
          id: string
          notes: string | null
          project_id: string
          updated_at: string
          visited_on: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          notes?: string | null
          project_id: string
          updated_at?: string
          visited_on?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          id?: string
          notes?: string | null
          project_id?: string
          updated_at?: string
          visited_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "inspections_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      inspection_areas: {
        Row: { id: string; project_id: string; name: string; created_by: string | null; created_at: string }
        Insert: { id?: string; project_id: string; name: string; created_by?: string | null; created_at?: string }
        Update: { id?: string; project_id?: string; name?: string; created_by?: string | null; created_at?: string }
        Relationships: []
      }
      inspection_schedules: {
        Row: {
          id: string; item_id: string; person_kind: string | null; person_id: string | null; person_name: string | null; scheduled_on: string
          sort_order: number; note: string | null; outcome: string; closed_at: string | null
          created_by: string | null; created_by_name: string | null; created_at: string
        }
        Insert: {
          id?: string; item_id: string; person_kind?: string | null; person_id?: string | null; person_name?: string | null; scheduled_on: string
          sort_order?: number; note?: string | null; outcome?: string; closed_at?: string | null
          created_by?: string | null; created_by_name?: string | null; created_at?: string
        }
        Update: {
          id?: string; item_id?: string; person_kind?: string | null; person_id?: string | null; person_name?: string | null; scheduled_on?: string
          sort_order?: number; note?: string | null; outcome?: string; closed_at?: string | null
          created_by?: string | null; created_by_name?: string | null; created_at?: string
        }
        Relationships: []
      }
      inspection_items: {
        Row: {
          area: string | null
          piece: string | null
          comment: string
          created_at: string
          created_by: string | null
          id: string
          inspection_id: string
          kind: string | null
          painter_id: string | null
          responsible: string
          third_party: string | null
          resolved_at: string | null
          resolved_by_name: string | null
          sort_order: number
          status: string
        }
        Insert: {
          area?: string | null
          piece?: string | null
          comment?: string
          created_at?: string
          created_by?: string | null
          id?: string
          inspection_id: string
          kind?: string | null
          painter_id?: string | null
          responsible?: string
          third_party?: string | null
          resolved_at?: string | null
          resolved_by_name?: string | null
          sort_order?: number
          status?: string
        }
        Update: {
          area?: string | null
          piece?: string | null
          comment?: string
          created_at?: string
          created_by?: string | null
          id?: string
          inspection_id?: string
          kind?: string | null
          painter_id?: string | null
          responsible?: string
          third_party?: string | null
          resolved_at?: string | null
          resolved_by_name?: string | null
          sort_order?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "inspection_items_painter_id_fkey"
            columns: ["painter_id"]
            isOneToOne: false
            referencedRelation: "contractors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspection_items_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "inspections"
            referencedColumns: ["id"]
          },
        ]
      }
      inspection_photos: {
        Row: {
          created_at: string
          id: string
          item_id: string
          kind: string
          path: string
          sort_order: number
        }
        Insert: {
          created_at?: string
          id?: string
          item_id: string
          kind?: string
          path: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string
          kind?: string
          path?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "inspection_photos_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "inspection_items"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          contacts: Json
          active: boolean
          address: string | null
          for_production: boolean
          contact_name: string | null
          created_at: string
          email: string | null
          id: string
          kind: string
          name: string
          notes: string | null
          phone: string | null
          rubros: string[]
          specialty: string | null
          updated_at: string
          whatsapp: string | null
        }
        Insert: {
          contacts?: Json
          active?: boolean
          address?: string | null
          for_production?: boolean
          contact_name?: string | null
          created_at?: string
          email?: string | null
          id?: string
          kind?: string
          name: string
          notes?: string | null
          phone?: string | null
          rubros?: string[]
          specialty?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          contacts?: Json
          active?: boolean
          address?: string | null
          for_production?: boolean
          contact_name?: string | null
          created_at?: string
          email?: string | null
          id?: string
          kind?: string
          name?: string
          notes?: string | null
          phone?: string | null
          rubros?: string[]
          specialty?: string | null
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: []
      }
      user_notification_preferences: {
        Row: { email_enabled: boolean | null; push_enabled: boolean | null; type_key: string; updated_at: string; updated_by: string | null; user_id: string }
        Insert: { email_enabled?: boolean | null; push_enabled?: boolean | null; type_key: string; updated_at?: string; updated_by?: string | null; user_id: string }
        Update: { email_enabled?: boolean | null; push_enabled?: boolean | null; type_key?: string; updated_at?: string; updated_by?: string | null; user_id?: string }
        Relationships: [
          { foreignKeyName: "user_notification_preferences_type_key_fkey"; columns: ["type_key"]; isOneToOne: false; referencedRelation: "notification_types"; referencedColumns: ["key"] },
          { foreignKeyName: "user_notification_preferences_user_id_fkey"; columns: ["user_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ]
      }
      project_stored_items: {
        Row: {
          id: string
          project_id: string
          project_item_id: string | null
          description: string
          qty: number
          unit: string | null
          origin: string
          purchase_line_id: string | null
          supplier_id: string | null
          location: string | null
          photo_path: string | null
          attachment_path: string | null
          attachment_name: string | null
          notes: string | null
          received_on: string
          received_by: string | null
          received_by_name: string | null
          status: string
          delivered_on: string | null
          delivered_to_employee_id: string | null
          delivered_to_contractor_id: string | null
          delivered_to_name: string | null
          delivered_by_name: string | null
          delivery_notes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          project_id: string
          project_item_id?: string | null
          description: string
          qty?: number
          unit?: string | null
          origin: string
          purchase_line_id?: string | null
          supplier_id?: string | null
          location?: string | null
          photo_path?: string | null
          attachment_path?: string | null
          attachment_name?: string | null
          notes?: string | null
          received_on?: string
          received_by?: string | null
          received_by_name?: string | null
          status?: string
          delivered_on?: string | null
          delivered_to_employee_id?: string | null
          delivered_to_contractor_id?: string | null
          delivered_to_name?: string | null
          delivered_by_name?: string | null
          delivery_notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          project_id?: string
          project_item_id?: string | null
          description?: string
          qty?: number
          unit?: string | null
          origin?: string
          purchase_line_id?: string | null
          supplier_id?: string | null
          location?: string | null
          photo_path?: string | null
          attachment_path?: string | null
          attachment_name?: string | null
          notes?: string | null
          received_on?: string
          received_by?: string | null
          received_by_name?: string | null
          status?: string
          delivered_on?: string | null
          delivered_to_employee_id?: string | null
          delivered_to_contractor_id?: string | null
          delivered_to_name?: string | null
          delivered_by_name?: string | null
          delivery_notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      project_stored_item_costs: {
        Row: {
          item_id: string
          total_cents: number
          updated_at: string
        }
        Insert: {
          item_id: string
          total_cents: number
          updated_at?: string
        }
        Update: {
          item_id?: string
          total_cents?: number
          updated_at?: string
        }
        Relationships: []
      }
      project_items: {
        Row: { area: string; area_not_ready: boolean; color_name: string | null; color_code: string | null; color_family: string | null; color_sample_id: string | null; waiting_client: boolean; block_id: string | null; created_at: string; created_by: string | null; designer_id: string | null; id: string; kind: string; name: string; needs_paint: boolean; next_visit: string | null; notes: string | null; project_id: string; quote_section_id: string | null; round: number; sort_order: number; stage: string; stage_since: string; updated_at: string }
        Insert: { area?: string; area_not_ready?: boolean; color_name?: string | null; color_code?: string | null; color_family?: string | null; color_sample_id?: string | null; waiting_client?: boolean; block_id?: string | null; created_at?: string; created_by?: string | null; designer_id?: string | null; id?: string; kind?: string; name: string; needs_paint?: boolean; next_visit?: string | null; notes?: string | null; project_id: string; quote_section_id?: string | null; round?: number; sort_order?: number; stage?: string; stage_since?: string; updated_at?: string }
        Update: { area?: string; area_not_ready?: boolean; color_name?: string | null; color_code?: string | null; color_family?: string | null; color_sample_id?: string | null; waiting_client?: boolean; block_id?: string | null; created_at?: string; created_by?: string | null; designer_id?: string | null; id?: string; kind?: string; name?: string; needs_paint?: boolean; next_visit?: string | null; notes?: string | null; project_id?: string; quote_section_id?: string | null; round?: number; sort_order?: number; stage?: string; stage_since?: string; updated_at?: string }
        Relationships: [
          { foreignKeyName: "project_items_project_id_fkey"; columns: ["project_id"]; isOneToOne: false; referencedRelation: "projects"; referencedColumns: ["id"] },
        ]
      }
      paint_colors: {
        Row: { hex: string | null; code: string; name: string; palette_code: string | null; line: string | null; active: boolean; source: string; created_at: string; updated_at: string }
        Insert: { hex?: string | null; code: string; name: string; palette_code?: string | null; line?: string | null; active?: boolean; source?: string; created_at?: string; updated_at?: string }
        Update: { hex?: string | null; code?: string; name?: string; palette_code?: string | null; line?: string | null; active?: boolean; source?: string; created_at?: string; updated_at?: string }
        Relationships: []
      }
      paint_color_uses: {
        Row: { id: string; color_code: string | null; color_label: string | null; project_id: string | null; project_label: string | null; piece: string | null; used_on: string | null; recorded_by: string | null; raw_name: string | null; raw_code: string | null; source: string; source_ref: string | null; created_at: string }
        Insert: { id?: string; color_code?: string | null; color_label?: string | null; project_id?: string | null; project_label?: string | null; piece?: string | null; used_on?: string | null; recorded_by?: string | null; raw_name?: string | null; raw_code?: string | null; source?: string; source_ref?: string | null; created_at?: string }
        Update: { id?: string; color_code?: string | null; color_label?: string | null; project_id?: string | null; project_label?: string | null; piece?: string | null; used_on?: string | null; recorded_by?: string | null; raw_name?: string | null; raw_code?: string | null; source?: string; source_ref?: string | null; created_at?: string }
        Relationships: []
      }
      project_item_colors: {
        Row: { hex: string | null; id: string; item_id: string; sort_order: number; location: string | null; name: string; code: string | null; family: string | null; sample_id: string | null; created_by: string | null; created_at: string }
        Insert: { hex?: string | null; id?: string; item_id: string; sort_order?: number; location?: string | null; name: string; code?: string | null; family?: string | null; sample_id?: string | null; created_by?: string | null; created_at?: string }
        Update: { hex?: string | null; id?: string; item_id?: string; sort_order?: number; location?: string | null; name?: string; code?: string | null; family?: string | null; sample_id?: string | null; created_by?: string | null; created_at?: string }
        Relationships: [
          { foreignKeyName: "project_item_colors_item_id_fkey"; columns: ["item_id"]; isOneToOne: false; referencedRelation: "project_items"; referencedColumns: ["id"] },
        ]
      }
      project_item_files: {
        Row: { created_at: string; created_by: string | null; drive_file_id: string; id: string; item_id: string; kind: string; linked: boolean; mime_type: string | null; name: string; round: number; size_bytes: number | null }
        Insert: { created_at?: string; created_by?: string | null; drive_file_id: string; id?: string; item_id: string; kind: string; linked?: boolean; mime_type?: string | null; name: string; round?: number; size_bytes?: number | null }
        Update: { created_at?: string; created_by?: string | null; drive_file_id?: string; id?: string; item_id?: string; kind?: string; linked?: boolean; mime_type?: string | null; name?: string; round?: number; size_bytes?: number | null }
        Relationships: [
          { foreignKeyName: "project_item_files_item_id_fkey"; columns: ["item_id"]; isOneToOne: false; referencedRelation: "project_items"; referencedColumns: ["id"] },
        ]
      }
      project_item_events: {
        Row: { actor_id: string | null; created_at: string; detail: string | null; from_stage: string | null; id: number; item_id: string; kind: string; to_stage: string | null }
        Insert: { actor_id?: string | null; created_at?: string; detail?: string | null; from_stage?: string | null; id?: number; item_id: string; kind: string; to_stage?: string | null }
        Update: { actor_id?: string | null; created_at?: string; detail?: string | null; from_stage?: string | null; id?: number; item_id?: string; kind?: string; to_stage?: string | null }
        Relationships: []
      }
      production_orders: {
        Row: { id: string; project_id: string; number: number; status: string; status_since: string; review_note: string | null; notes: string | null; sent_at: string | null; created_by: string | null; created_at: string; updated_at: string; reviewed_by: string | null; reviewed_at: string | null; no_hardware: boolean; code: string }
        Insert: { id?: string; project_id: string; number?: number; status?: string; status_since?: string; review_note?: string | null; notes?: string | null; sent_at?: string | null; created_by?: string | null; created_at?: string; updated_at?: string; reviewed_by?: string | null; reviewed_at?: string | null; no_hardware?: boolean; code?: string }
        Update: { id?: string; project_id?: string; number?: number; status?: string; status_since?: string; review_note?: string | null; notes?: string | null; sent_at?: string | null; created_by?: string | null; created_at?: string; updated_at?: string; reviewed_by?: string | null; reviewed_at?: string | null; no_hardware?: boolean; code?: string }
        Relationships: [{ foreignKeyName: "production_orders_project_id_fkey"; columns: ["project_id"]; isOneToOne: false; referencedRelation: "projects"; referencedColumns: ["id"] }]
      }
      production_order_items: {
        Row: { order_id: string; item_id: string; color: string | null; sort_order: number; created_at: string }
        Insert: { order_id: string; item_id: string; color?: string | null; sort_order?: number; created_at?: string }
        Update: { order_id?: string; item_id?: string; color?: string | null; sort_order?: number; created_at?: string }
        Relationships: [{ foreignKeyName: "production_order_items_order_id_fkey"; columns: ["order_id"]; isOneToOne: false; referencedRelation: "production_orders"; referencedColumns: ["id"] }, { foreignKeyName: "production_order_items_item_id_fkey"; columns: ["item_id"]; isOneToOne: true; referencedRelation: "project_items"; referencedColumns: ["id"] }]
      }
      production_order_files: {
        Row: { id: string; order_id: string; kind: string; linked: boolean; drive_file_id: string; name: string; mime_type: string | null; size_bytes: number | null; created_by: string | null; created_at: string; supplier_row_id: string | null }
        Insert: { id?: string; order_id: string; kind: string; linked?: boolean; drive_file_id: string; name: string; mime_type?: string | null; size_bytes?: number | null; created_by?: string | null; created_at?: string; supplier_row_id?: string | null }
        Update: { id?: string; order_id?: string; kind?: string; linked?: boolean; drive_file_id?: string; name?: string; mime_type?: string | null; size_bytes?: number | null; created_by?: string | null; created_at?: string; supplier_row_id?: string | null }
        Relationships: [{ foreignKeyName: "production_order_files_order_id_fkey"; columns: ["order_id"]; isOneToOne: false; referencedRelation: "production_orders"; referencedColumns: ["id"] }]
      }
      material_reserves: {
        Row: { id: string; supplier_id: string; reserved_on: string; expires_on: string | null; reference: string | null; notes: string | null; created_by: string | null; created_at: string; updated_at: string }
        Insert: { id?: string; supplier_id: string; reserved_on?: string; expires_on?: string | null; reference?: string | null; notes?: string | null; created_by?: string | null; created_at?: string; updated_at?: string }
        Update: { id?: string; supplier_id?: string; reserved_on?: string; expires_on?: string | null; reference?: string | null; notes?: string | null; created_by?: string | null; created_at?: string; updated_at?: string }
        Relationships: [{ foreignKeyName: "material_reserves_supplier_id_fkey"; columns: ["supplier_id"]; isOneToOne: false; referencedRelation: "suppliers"; referencedColumns: ["id"] }]
      }
      material_reserve_projects: {
        Row: { reserve_id: string; project_id: string }
        Insert: { reserve_id: string; project_id: string }
        Update: { reserve_id?: string; project_id?: string }
        Relationships: [
          { foreignKeyName: "material_reserve_projects_reserve_id_fkey"; columns: ["reserve_id"]; isOneToOne: false; referencedRelation: "material_reserves"; referencedColumns: ["id"] },
          { foreignKeyName: "material_reserve_projects_project_id_fkey"; columns: ["project_id"]; isOneToOne: false; referencedRelation: "projects"; referencedColumns: ["id"] },
        ]
      }
      material_reserve_lines: {
        Row: { id: string; reserve_id: string; board: string; thickness_mm: number; quantity: number; unit_cost_cents: number; sort_order: number; created_at: string }
        Insert: { id?: string; reserve_id: string; board: string; thickness_mm: number; quantity: number; unit_cost_cents?: number; sort_order?: number; created_at?: string }
        Update: { id?: string; reserve_id?: string; board?: string; thickness_mm?: number; quantity?: number; unit_cost_cents?: number; sort_order?: number; created_at?: string }
        Relationships: [{ foreignKeyName: "material_reserve_lines_reserve_id_fkey"; columns: ["reserve_id"]; isOneToOne: false; referencedRelation: "material_reserves"; referencedColumns: ["id"] }]
      }
      production_order_reserve_uses: {
        Row: { id: string; order_id: string; line_id: string; quantity: number; unit_cost_cents: number; created_by: string | null; created_at: string }
        Insert: { id?: string; order_id: string; line_id: string; quantity: number; unit_cost_cents?: number; created_by?: string | null; created_at?: string }
        Update: { id?: string; order_id?: string; line_id?: string; quantity?: number; unit_cost_cents?: number; created_by?: string | null; created_at?: string }
        Relationships: [
          { foreignKeyName: "production_order_reserve_uses_order_id_fkey"; columns: ["order_id"]; isOneToOne: false; referencedRelation: "production_orders"; referencedColumns: ["id"] },
          { foreignKeyName: "production_order_reserve_uses_line_id_fkey"; columns: ["line_id"]; isOneToOne: false; referencedRelation: "material_reserve_lines"; referencedColumns: ["id"] },
        ]
      }
      production_order_suppliers: {
        Row: { id: string; order_id: string; supplier_id: string; supplies: string; supplies_note: string | null; amount_cents: number; delivery_date: string | null; created_by: string | null; created_at: string }
        Insert: { id?: string; order_id: string; supplier_id: string; supplies: string; supplies_note?: string | null; amount_cents: number; delivery_date?: string | null; created_by?: string | null; created_at?: string }
        Update: { id?: string; order_id?: string; supplier_id?: string; supplies?: string; supplies_note?: string | null; amount_cents?: number; delivery_date?: string | null; created_by?: string | null; created_at?: string }
        Relationships: [
          { foreignKeyName: "production_order_suppliers_order_id_fkey"; columns: ["order_id"]; isOneToOne: false; referencedRelation: "production_orders"; referencedColumns: ["id"] },
          { foreignKeyName: "production_order_suppliers_supplier_id_fkey"; columns: ["supplier_id"]; isOneToOne: false; referencedRelation: "suppliers"; referencedColumns: ["id"] },
        ]
      }
      production_order_labor: {
        Row: { id: string; order_id: string; item_id: string | null; rate_id: string | null; contractor_type: string; fase: string | null; unidad: string; description: string; quantity: number; unit_price_cents: number; created_at: string }
        Insert: { id?: string; order_id: string; item_id?: string | null; rate_id?: string | null; contractor_type: string; fase?: string | null; unidad: string; description: string; quantity: number; unit_price_cents: number; created_at?: string }
        Update: { id?: string; order_id?: string; item_id?: string | null; rate_id?: string | null; contractor_type?: string; fase?: string | null; unidad?: string; description?: string; quantity?: number; unit_price_cents?: number; created_at?: string }
        Relationships: [{ foreignKeyName: "production_order_labor_order_id_fkey"; columns: ["order_id"]; isOneToOne: false; referencedRelation: "production_orders"; referencedColumns: ["id"] }]
      }
      production_order_hardware: {
        Row: { id: string; order_id: string; source: string; inventory_item_id: string | null; description: string; quantity: number; unit: string | null; notes: string | null; created_at: string; variant_id: string | null; reserved_qty: number; request_id: string | null; supplier_id: string | null }
        Insert: { id?: string; order_id: string; source: string; inventory_item_id?: string | null; description: string; quantity: number; unit?: string | null; notes?: string | null; created_at?: string; variant_id?: string | null; reserved_qty?: number; request_id?: string | null; supplier_id?: string | null }
        Update: { id?: string; order_id?: string; source?: string; inventory_item_id?: string | null; description?: string; quantity?: number; unit?: string | null; notes?: string | null; created_at?: string; variant_id?: string | null; reserved_qty?: number; request_id?: string | null; supplier_id?: string | null }
        Relationships: [{ foreignKeyName: "production_order_hardware_order_id_fkey"; columns: ["order_id"]; isOneToOne: false; referencedRelation: "production_orders"; referencedColumns: ["id"] }]
      }
      production_order_materials: {
        Row: { id: string; order_id: string; material: string; quantity: number; unit: string; notes: string | null; created_at: string }
        Insert: { id?: string; order_id: string; material: string; quantity: number; unit?: string; notes?: string | null; created_at?: string }
        Update: { id?: string; order_id?: string; material?: string; quantity?: number; unit?: string; notes?: string | null; created_at?: string }
        Relationships: [{ foreignKeyName: "production_order_materials_order_id_fkey"; columns: ["order_id"]; isOneToOne: false; referencedRelation: "production_orders"; referencedColumns: ["id"] }]
      }
      petty_cash_boxes: {
        Row: { id: string; name: string; holder_email: string; fund_cents: number; alert_cents: number; drive_folder_id: string | null; active: boolean; sort_order: number; created_at: string }
        Insert: { id?: string; name: string; holder_email: string; fund_cents: number; alert_cents?: number; drive_folder_id?: string | null; active?: boolean; sort_order?: number; created_at?: string }
        Update: { id?: string; name?: string; holder_email?: string; fund_cents?: number; alert_cents?: number; drive_folder_id?: string | null; active?: boolean; sort_order?: number; created_at?: string }
        Relationships: []
      }
      petty_cash_entries: {
        Row: { id: string; box_id: string; kind: string; amount_cents: number; category: string | null; description: string | null; project_id: string | null; photos: Json; spent_on: string; counted_cents: number | null; replenishment_id: string | null; created_by: string | null; created_by_name: string | null; created_at: string }
        Insert: { id?: string; box_id: string; kind: string; amount_cents: number; category?: string | null; description?: string | null; project_id?: string | null; photos?: Json; spent_on?: string; counted_cents?: number | null; replenishment_id?: string | null; created_by?: string | null; created_by_name?: string | null; created_at?: string }
        Update: { id?: string; box_id?: string; kind?: string; amount_cents?: number; category?: string | null; description?: string | null; project_id?: string | null; photos?: Json; spent_on?: string; counted_cents?: number | null; replenishment_id?: string | null; created_by?: string | null; created_by_name?: string | null; created_at?: string }
        Relationships: [{ foreignKeyName: "petty_cash_entries_project_id_fkey"; columns: ["project_id"]; isOneToOne: false; referencedRelation: "projects"; referencedColumns: ["id"] }]
      }
      inventory_offcuts: {
        Row: { id: string; material: string; thickness_mm: number | null; length_mm: number; width_mm: number; qty: number; notes: string | null; status: string; order_id: string | null; supplier_row_id: string | null; created_by: string | null; created_by_name: string | null; created_at: string; used_project_id: string | null; closed_by: string | null; closed_by_name: string | null; closed_at: string | null; closed_note: string | null }
        Insert: { id?: string; material: string; thickness_mm?: number | null; length_mm: number; width_mm: number; qty?: number; notes?: string | null; status?: string; order_id?: string | null; supplier_row_id?: string | null; created_by?: string | null; created_by_name?: string | null; created_at?: string; used_project_id?: string | null; closed_by?: string | null; closed_by_name?: string | null; closed_at?: string | null; closed_note?: string | null }
        Update: { id?: string; material?: string; thickness_mm?: number | null; length_mm?: number; width_mm?: number; qty?: number; notes?: string | null; status?: string; order_id?: string | null; supplier_row_id?: string | null; created_by?: string | null; created_by_name?: string | null; created_at?: string; used_project_id?: string | null; closed_by?: string | null; closed_by_name?: string | null; closed_at?: string | null; closed_note?: string | null }
        Relationships: [
          { foreignKeyName: "inventory_offcuts_order_id_fkey"; columns: ["order_id"]; isOneToOne: false; referencedRelation: "production_orders"; referencedColumns: ["id"] },
          { foreignKeyName: "inventory_offcuts_used_project_id_fkey"; columns: ["used_project_id"]; isOneToOne: false; referencedRelation: "projects"; referencedColumns: ["id"] },
        ]
      }
      staff_app_access: {
        Row: { employee_id: string; token_hash: string; active: boolean; created_by: string | null; created_at: string; last_used_at: string | null }
        Insert: { employee_id: string; token_hash: string; active?: boolean; created_by?: string | null; created_at?: string; last_used_at?: string | null }
        Update: { employee_id?: string; token_hash?: string; active?: boolean; created_by?: string | null; created_at?: string; last_used_at?: string | null }
        Relationships: []
      }
      production_receptions: {
        Row: { id: string; order_id: string; supplier_row_id: string; complete: boolean; retales: string; note: string | null; photos: Json; received_by: string | null; received_at: string }
        Insert: { id?: string; order_id: string; supplier_row_id: string; complete: boolean; retales: string; note?: string | null; photos?: Json; received_by?: string | null; received_at?: string }
        Update: { id?: string; order_id?: string; supplier_row_id?: string; complete?: boolean; retales?: string; note?: string | null; photos?: Json; received_by?: string | null; received_at?: string }
        Relationships: []
      }
      production_reception_issues: {
        Row: { id: string; order_id: string; supplier_row_id: string; kind: string; description: string; photos: Json; status: string; created_by: string | null; created_at: string; claimed_by: string | null; claimed_at: string | null; resolved_by: string | null; resolved_at: string | null; resolution_note: string | null }
        Insert: { id?: string; order_id: string; supplier_row_id: string; kind: string; description: string; photos?: Json; status?: string; created_by?: string | null; created_at?: string; claimed_by?: string | null; claimed_at?: string | null; resolved_by?: string | null; resolved_at?: string | null; resolution_note?: string | null }
        Update: { id?: string; order_id?: string; supplier_row_id?: string; kind?: string; description?: string; photos?: Json; status?: string; created_by?: string | null; created_at?: string; claimed_by?: string | null; claimed_at?: string | null; resolved_by?: string | null; resolved_at?: string | null; resolution_note?: string | null }
        Relationships: []
      }
      production_order_assemblers: {
        Row: { id: string; order_id: string; employee_id: string | null; contractor_id: string | null; created_at: string }
        Insert: { id?: string; order_id: string; employee_id?: string | null; contractor_id?: string | null; created_at?: string }
        Update: { id?: string; order_id?: string; employee_id?: string | null; contractor_id?: string | null; created_at?: string }
        Relationships: []
      }
      production_authorizations: {
        Row: { id: string; order_id: string; kind: string; from_status: string; items: Json; photos: Json; checklist: Json; final_date: string | null; notes: string | null; approved_by: string | null; received_employee_id: string | null; received_contractor_id: string | null; created_at: string }
        Insert: { id?: string; order_id: string; kind: string; from_status: string; items?: Json; photos?: Json; checklist?: Json; final_date?: string | null; notes?: string | null; approved_by?: string | null; received_employee_id?: string | null; received_contractor_id?: string | null; created_at?: string }
        Update: { id?: string; order_id?: string; kind?: string; from_status?: string; items?: Json; photos?: Json; checklist?: Json; final_date?: string | null; notes?: string | null; approved_by?: string | null; received_employee_id?: string | null; received_contractor_id?: string | null; created_at?: string }
        Relationships: []
      }
      production_order_events: {
        Row: { id: number; order_id: string; kind: string; from_status: string | null; to_status: string | null; detail: string | null; actor_id: string | null; created_at: string }
        Insert: { id?: number; order_id: string; kind: string; from_status?: string | null; to_status?: string | null; detail?: string | null; actor_id?: string | null; created_at?: string }
        Update: { id?: number; order_id?: string; kind?: string; from_status?: string | null; to_status?: string | null; detail?: string | null; actor_id?: string | null; created_at?: string }
        Relationships: []
      }
      paint_samples: {
        Row: { hex: string | null; created_at: string; id: string; kind: string; name: string; official_code: string | null; sort_order: number; status: string; done_at: string | null; updated_at: string; veneer_type_id: string | null; work_order_id: string }
        Insert: { hex?: string | null; created_at?: string; id?: string; kind: string; name: string; official_code?: string | null; sort_order?: number; status?: string; done_at?: string | null; updated_at?: string; veneer_type_id?: string | null; work_order_id: string }
        Update: { hex?: string | null; created_at?: string; id?: string; kind?: string; name?: string; official_code?: string | null; sort_order?: number; status?: string; done_at?: string | null; updated_at?: string; veneer_type_id?: string | null; work_order_id?: string }
        Relationships: []
      }
      veneer_types: {
        Row: { active: boolean; created_at: string; id: string; name: string; sort_order: number }
        Insert: { active?: boolean; created_at?: string; id?: string; name: string; sort_order?: number }
        Update: { active?: boolean; created_at?: string; id?: string; name?: string; sort_order?: number }
        Relationships: []
      }
      sample_painters: {
        Row: { active: boolean; contractor_id: string; last_turn_at: string | null; sort_order: number }
        Insert: { active?: boolean; contractor_id: string; last_turn_at?: string | null; sort_order?: number }
        Update: { active?: boolean; contractor_id?: string; last_turn_at?: string | null; sort_order?: number }
        Relationships: []
      }
      work_orders: {
        Row: { assignee_contractor_id: string | null; assignee_employee_id: string | null; created_at: string; done_at: string | null; drive_folder_id: string | null; due_date: string | null; id: string; kind: string; notes: string | null; production_order_id: string | null; project_id: string | null; requested_by: string | null; started_at: string | null; status: string; title: string; updated_at: string }
        Insert: { assignee_contractor_id?: string | null; assignee_employee_id?: string | null; created_at?: string; done_at?: string | null; drive_folder_id?: string | null; due_date?: string | null; id?: string; kind?: string; notes?: string | null; production_order_id?: string | null; project_id?: string | null; requested_by?: string | null; started_at?: string | null; status?: string; title: string; updated_at?: string }
        Update: { assignee_contractor_id?: string | null; assignee_employee_id?: string | null; created_at?: string; done_at?: string | null; drive_folder_id?: string | null; due_date?: string | null; id?: string; kind?: string; notes?: string | null; production_order_id?: string | null; project_id?: string | null; requested_by?: string | null; started_at?: string | null; status?: string; title?: string; updated_at?: string }
        Relationships: [
          { foreignKeyName: "work_orders_project_id_fkey"; columns: ["project_id"]; isOneToOne: false; referencedRelation: "projects"; referencedColumns: ["id"] },
          { foreignKeyName: "work_orders_assignee_employee_id_fkey"; columns: ["assignee_employee_id"]; isOneToOne: false; referencedRelation: "payroll_employees"; referencedColumns: ["id"] },
          { foreignKeyName: "work_orders_requested_by_fkey"; columns: ["requested_by"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ]
      }
      work_order_files: {
        Row: { role: string; sample_id: string | null; created_at: string; drive_file_id: string; id: string; mime_type: string | null; name: string; size_bytes: number | null; uploaded_by: string | null; work_order_id: string }
        Insert: { role?: string; sample_id?: string | null; created_at?: string; drive_file_id: string; id?: string; mime_type?: string | null; name: string; size_bytes?: number | null; uploaded_by?: string | null; work_order_id: string }
        Update: { role?: string; sample_id?: string | null; created_at?: string; drive_file_id?: string; id?: string; mime_type?: string | null; name?: string; size_bytes?: number | null; uploaded_by?: string | null; work_order_id?: string }
        Relationships: [
          { foreignKeyName: "work_order_files_work_order_id_fkey"; columns: ["work_order_id"]; isOneToOne: false; referencedRelation: "work_orders"; referencedColumns: ["id"] },
        ]
      }
      work_order_events: {
        Row: { actor_id: string | null; created_at: string; detail: string | null; from_status: string | null; id: number; kind: string; to_status: string | null; work_order_id: string }
        Insert: { actor_id?: string | null; created_at?: string; detail?: string | null; from_status?: string | null; id?: number; kind: string; to_status?: string | null; work_order_id: string }
        Update: { actor_id?: string | null; created_at?: string; detail?: string | null; from_status?: string | null; id?: number; kind?: string; to_status?: string | null; work_order_id?: string }
        Relationships: [
          { foreignKeyName: "work_order_events_work_order_id_fkey"; columns: ["work_order_id"]; isOneToOne: false; referencedRelation: "work_orders"; referencedColumns: ["id"] },
          { foreignKeyName: "work_order_events_actor_id_fkey"; columns: ["actor_id"]; isOneToOne: false; referencedRelation: "profiles"; referencedColumns: ["id"] },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      project_stored_items_list: {
        Args: { p_project?: string | null }
        Returns: {
          id: string; project_id: string; project_name: string; project_item_id: string | null; project_item_name: string | null
          description: string; qty: number; unit: string | null; origin: string; supplier_id: string | null; supplier_name: string | null
          location: string | null; photo_path: string | null; notes: string | null; received_on: string; received_by_name: string | null
          status: string; delivered_on: string | null; delivered_to_name: string | null; delivered_by_name: string | null; delivery_notes: string | null
          total_cents: number | null; created_at: string; attachment_path: string | null; attachment_name: string | null
        }[]
      }
      project_incoming_items: {
        Args: { p_project?: string | null }
        Returns: { id: string; project_id: string; project_name: string; description: string; qty: number; unit: string | null; status: string; requested_by: string | null; created_at: string; photo_path: string | null; notes: string | null; attachment_path: string | null; attachment_name: string | null }[]
      }
      stored_item_people: {
        Args: Record<string, never>
        Returns: { kind: string; id: string; name: string; detail: string | null }[]
      }
      stored_item_project_items: {
        Args: { p_project: string }
        Returns: { id: string; label: string }[]
      }
      purchase_line_destinations: {
        Args: Record<string, never>
        Returns: { line_id: string; for_project: boolean; project_id: string | null; project_name: string | null; photo_path: string | null; notes: string | null; requested_by: string | null; attachment_path: string | null; attachment_name: string | null }[]
      }
      known_colors: {
        Args: Record<string, never>
        Returns: { name: string; code: string | null; family: string | null; projects: number; from_samples: boolean; hex: string | null }[]
      }
      save_item_color: {
        Args: { p_id: string | null; p_item: string; p_location: string | null; p_name: string; p_code: string | null; p_family: string | null; p_sample: string | null }
        Returns: string
      }
      insurance_month_reminders: {
        Args: { p_token: string }
        Returns: number
      }
      resolve_insurance_task: {
        Args: { p_id: string; p_done: boolean }
        Returns: undefined
      }
      taller_not_started_notices: {
        Args: { p_token: string }
        Returns: number
      }
      material_reserve_expiry_reminders: {
        Args: { p_token: string }
        Returns: number
      }
      production_order_fix_reminders: {
        Args: { p_token: string }
        Returns: number
      }
      prior_color_uses: {
        Args: { p_palette: string; p_exclude_work_order?: string | null }
        Returns: { source: string; project_name: string | null; piece: string | null; used_on: string | null; status: string | null }[]
      }
      paint_color_history: {
        Args: Record<string, never>
        Returns: { code: string | null; color_name: string; project_id: string | null; project_name: string | null; piece: string | null; used_on: string | null; source: string }[]
      }
      my_taller_kinds: {
        Args: Record<string, never>
        Returns: string[] | null
      }
      taller_user_names: {
        Args: { p_ids: string[] }
        Returns: { user_id: string; name: string | null }[]
      }
      project_color_samples: {
        Args: { p_project: string }
        Returns: { id: string; name: string; family: string; code: string | null; status: string; photo_file_id: string | null; requested_at: string; items: number; hex: string | null }[]
      }
      set_item_color_sample: {
        Args: { p_item: string; p_sample: string }
        Returns: undefined
      }
      set_request_attachment: {
        Args: { p_id: string; p_path: string | null; p_name: string | null }
        Returns: string | null
      }
      set_request_notes: {
        Args: { p_id: string; p_notes: string }
        Returns: undefined
      }
      set_request_photo: {
        Args: { p_id: string; p_path: string | null }
        Returns: string | null
      }
      set_stored_item_cost: {
        Args: { p_item: string; p_cents: number | null }
        Returns: undefined
      }
      inspection_painters: {
        Args: Record<PropertyKey, never>
        Returns: { id: string; name: string; active: boolean }[]
      }
      inspection_people: {
        Args: Record<PropertyKey, never>
        Returns: { kind: string; id: string; name: string; role: string }[]
      }
      schedule_inspection_items: {
        Args: { p_item_ids: string[]; p_person_kind: string; p_person_id: string; p_date: string; p_note?: string | null }
        Returns: number
      }
      rename_inspection_area: {
        Args: { p_id: string; p_name: string }
        Returns: undefined
      }
      merge_inspection_areas: {
        Args: { p_from: string; p_into: string }
        Returns: number
      }
      plan_inspection_items: {
        Args: { p_item_ids: string[]; p_date: string; p_before?: string | null; p_person_kind?: string | null; p_person_id?: string | null }
        Returns: number
      }
      assign_inspection_schedules: {
        Args: { p_ids: string[]; p_person_kind?: string | null; p_person_id?: string | null }
        Returns: number
      }
      import_quote_items: {
        Args: { p_project: string }
        Returns: number
      }
      quote_items_pending: {
        Args: { p_project: string }
        Returns: number
      }
      move_production_order: {
        Args: { p_order: string; p_from: string; p_to: string; p_actor: string; p_assemblers?: Json; p_authorization?: Json }
        Returns: undefined
      }
      taller_painters: {
        Args: Record<PropertyKey, never>
        Returns: { contractor_id: string; name: string; photo_path: string | null; has_email: boolean; in_turn: boolean; turn_rank: number | null }[]
      }
      taller_contact_emails: {
        Args: { p_contractor: string | null; p_user: string | null }
        Returns: { contractor_email: string | null; contractor_name: string | null; user_email: string | null; user_name: string | null }[]
      }
      taller_people: {
        Args: Record<PropertyKey, never>
        Returns: { employee_id: string; name: string; position: string | null; photo_path: string | null; user_id: string | null }[]
      }
      taller_projects: {
        Args: Record<PropertyKey, never>
        Returns: { id: string; name: string; status: string }[]
      }
      taller_project_folder: {
        Args: { p_project: string }
        Returns: string | null
      }
      project_designers_list: {
        Args: { p_project: string }
        Returns: { employee_id: string; name: string; position: string | null; active: boolean; has_access: boolean }[]
      }
      project_item_recipe_categories: {
        Args: { p_ids: string[] }
        Returns: { item_id: string; categories: string[] | null }[]
      }
      hardware_variant_options: {
        Args: Record<string, never>
        Returns: { variant_id: string; item_id: string; name: string; variant: string | null; unit: string | null; category: string | null; stock: number; photo_path: string | null }[]
      }
      my_staff_photo: {
        Args: Record<string, never>
        Returns: { bucket: string; path: string }[]
      }
      production_order_creators: {
        Args: Record<string, never>
        Returns: { order_id: string; name: string }[]
      }
      petty_cash_add_expense: {
        Args: { p_box: string; p_amount_cents: number; p_category: string; p_description: string; p_project: string | null; p_photos: Json; p_spent_on: string | null }
        Returns: string
      }
      petty_cash_delete_expense: {
        Args: { p_id: string }
        Returns: Json
      }
      petty_cash_replenish: {
        Args: { p_box: string; p_counted_cents: number; p_amount_cents: number; p_note: string | null }
        Returns: string
      }
      hardware_to_reserve: {
        Args: Record<string, never>
        Returns: { line_id: string; order_id: string; order_number: number; order_code: string; project_id: string; project_name: string; name: string; unit: string | null; quantity: number; reserved_qty: number; stock: number; request_status: string | null; approved_at: string }[]
      }
      reserve_order_hardware: {
        Args: { p_line: string; p_qty: number; p_location: string }
        Returns: string | null
      }
      order_hardware_status: {
        Args: { p_order: string }
        Returns: { line_id: string; reserved_qty: number; locations: string | null; request_status: string | null; stored_qty: number }[]
      }
      material_reserve_project_names: {
        Args: Record<string, never>
        Returns: { reserve_id: string; project_id: string; name: string }[]
      }
      material_reserve_use_list: {
        Args: Record<string, never>
        Returns: { line_id: string; order_id: string; order_number: number; order_code: string; project_name: string; quantity: number }[]
      }
      project_designer_photos: {
        Args: Record<string, never>
        Returns: { employee_id: string; photo_path: string }[]
      }
      production_supplier_picks: {
        Args: Record<string, never>
        Returns: { id: string; name: string; rubros: string[] | null; uses: Record<string, number> | null }[]
      }
      production_supplier_options: {
        Args: Record<string, never>
        Returns: { id: string; name: string; kind: string }[]
      }
      project_designer_names: {
        Args: Record<string, never>
        Returns: { project_id: string; names: string[] }[]
      }
      item_events: {
        Args: { p_item: string }
        Returns: { id: number; kind: string; from_stage: string | null; to_stage: string | null; detail: string | null; actor_name: string | null; created_at: string }[]
      }
      labor_rate_options: {
        Args: Record<string, never>
        Returns: { id: string; contractor_type: string; fase: string | null; unidad: string; descripcion: string; precio_cents: number }[]
      }
      hardware_item_options: {
        Args: Record<string, never>
        Returns: { id: string; name: string; unit: string | null; category: string | null }[]
      }
      color_options: {
        Args: { p_project: string }
        Returns: { label: string; from_project: boolean }[]
      }
      project_designer_options: {
        Args: Record<string, never>
        Returns: { project_id: string; employee_id: string; name: string }[]
      }
      my_employee_id: {
        Args: Record<string, never>
        Returns: string | null
      }
      my_contractor_id: {
        Args: Record<string, never>
        Returns: string | null
      }
      designer_candidates: {
        Args: Record<string, never>
        Returns: { id: string; name: string; position: string | null; has_access: boolean; turn_rank: number | null }[]
      }
      designer_turns_taken: {
        Args: { p_employee_ids: string[] }
        Returns: undefined
      }
      designer_project_quotes: {
        Args: { p_project: string }
        Returns: { id: string; number: string; status: string; quote_date: string; client_name: string; designer_name: string; project_name: string; items: number }[]
      }
      designer_quote: {
        Args: { p_quote: string }
        Returns: Json | null
      }
      project_supplies: {
        Args: { p_project: string }
        Returns: {
          movement_id: string
          issued_on: string
          issue_id: string
          variant_id: string
          item_name: string
          variant_label: string
          photo_path: string | null
          unit: string
          qty: number
          recipient: string | null
          unit_cost_cents: number | null
        }[]
      }
      inspection_projects: {
        Args: { p_id?: string | null }
        Returns: {
          id: string
          name: string
          client_name: string | null
          location: string | null
          status: string
        }[]
      }
      attendance_roster: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          name: string
          status: string
          categoria: string
          start_date: string | null
          end_date: string | null
          sort_order: number
        }[]
      }
      register_inventory_issue: {
        Args: {
          p_issued_on: string | null
          p_employee_id: string | null
          p_contractor_id: string | null
          p_project_id: string | null
          p_internal_use: string | null
          p_notes: string | null
          p_lines: Json
        }
        Returns: string
      }
      request_inventory_adjustment: {
        Args: { p_reason: string; p_notes: string; p_counted: boolean; p_lines: Json }
        Returns: string
      }
      review_inventory_adjustment: {
        Args: { p_id: string; p_approve: boolean; p_note: string | null }
        Returns: undefined
      }
      register_inventory_adjustment: {
        Args: { p_reason: string; p_notes: string | null; p_counted: boolean; p_lines: Json }
        Returns: string
      }
      create_purchase_order: {
        Args: { p_supplier_id: string; p_request_ids: string[]; p_notes: string | null }
        Returns: string
      }
      receive_purchase_order: {
        Args: { p_order_id: string; p_received_on: string | null; p_lines: Json }
        Returns: undefined
      }
      set_inventory_summary_token: {
        Args: { p_token: string }
        Returns: undefined
      }
      sales_people: {
        Args: Record<PropertyKey, never>
        Returns: { id: string; name: string }[]
      }
      approve_opportunity: {
        Args: { p_id: string; p_project_name: string | null; p_project_id: string | null; p_quote_ids?: string[] | null; p_designer_ids?: string[] | null }
        Returns: string
      }
      save_quote: {
        Args: { p_quote: Json; p_sections: Json; p_lines: Json; p_expected?: string | null }
        Returns: string
      }
      set_quote_status: {
        Args: { p_id: string; p_status: string; p_lost_reason?: string | null; p_lost_note?: string | null; p_project_name?: string | null; p_project_id?: string | null; p_also?: string[] | null; p_designer_ids?: string[] | null }
        Returns: string | null
      }
      quote_projects: {
        Args: Record<PropertyKey, never>
        Returns: { id: string; name: string; status: string; designer_id: string | null; client_id: string | null }[]
      }
      sales_weekly_follow_up: {
        Args: { p_token: string }
        Returns: number
      }
      record_integration_run: {
        Args: { p_token: string | null; p_key: string; p_ok: boolean; p_detail?: string | null }
        Returns: undefined
      }
      jotform_last_activity: {
        Args: Record<PropertyKey, never>
        Returns: { form: string; last_at: string | null }[]
      }
      sync_holidays: {
        Args: { p_token: string | null; p_year: number; p_items: Json }
        Returns: number
      }
      set_project_drive_folder: {
        Args: { p_id: string; p_folder_id: string }
        Returns: string
      }
      lend_tools: {
        Args: { p_tool_ids: string[]; p_employee_id: string | null; p_contractor_id: string | null; p_project_id: string | null; p_due_on: string | null; p_notes: string | null }
        Returns: number
      }
      return_tool: {
        Args: { p_loan_id: string; p_condition: string; p_notes: string | null; p_returned_on: string | null }
        Returns: undefined
      }
      inventory_pending_returns: {
        Args: { p_employee_id: string | null; p_contractor_id: string | null }
        Returns: {
          kind: string
          id: string
          name: string
          photo_path: string | null
          employee_id: string | null
          contractor_id: string | null
          person: string | null
          since: string
          due_on: string | null
          overdue: boolean
          qty: number
          unit: string | null
          project: string | null
        }[]
      }
      inventory_tool_overdue_notices: {
        Args: { p_token: string }
        Returns: number
      }
      inventory_daily_summary: {
        Args: { p_token: string }
        Returns: Json
      }
      inventory_people: {
        Args: Record<PropertyKey, never>
        Returns: {
          kind: string
          id: string
          name: string
          active: boolean
          contractor_type: string | null
          photo_path: string | null
        }[]
      }
      close_contractor_pay_period: {
        Args: { p_period: string }
        Returns: Json
      }
      staff_people: {
        Args: Record<PropertyKey, never>
        Returns: {
          kind: string
          id: string
          name: string
          group_key: string
          position: string | null
          active: boolean
          start_date: string | null
          sort_order: number
          id_document: string | null
          id_document_type: string | null
          id_document_path: string | null
          nationality: string | null
          birth_date: string | null
          phone: string | null
          email: string | null
          address: string | null
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          photo_path: string | null
        }[]
      }
      zero_contractor_balance: {
        Args: { p_contractor_id: string; p_date: string; p_note: string }
        Returns: number
      }
      reopen_contractor_pay_period: {
        Args: { p_period: string }
        Returns: undefined
      }
      contractor_contract_pending_cents: {
        Args: { p_contract: string }
        Returns: number
      }
      contractor_contract_value_cents: {
        Args: { p_contract: string }
        Returns: number
      }
      active_projects_for_forms: {
        Args: Record<PropertyKey, never>
        Returns: { id: string; name: string }[]
      }
      ingest_project_delivery: {
        Args: { p_token: string; p_data: Json }
        Returns: Json
      }
      finish_project_delivery: {
        Args: { p_token: string; p_id: string; p_data: Json }
        Returns: undefined
      }
      ingest_attendance_punch: {
        Args: { p_token: string; p_data: Json }
        Returns: string | null
      }
      ingest_money_request: {
        Args: { p_token: string; p_data: Json }
        Returns: string | null
      }
      ingest_staff_intake: {
        Args: { p_token: string; p_data: Json }
        Returns: string | null
      }
      register_contractor_payment: {
        Args: {
          p_contractor_id: string
          p_date: string
          p_lines: Json
          p_loose_cents: number
          p_notes: string | null
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
