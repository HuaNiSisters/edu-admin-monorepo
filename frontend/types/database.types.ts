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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      _prisma_migrations: {
        Row: {
          applied_steps_count: number
          checksum: string
          finished_at: string | null
          id: string
          logs: string | null
          migration_name: string
          rolled_back_at: string | null
          started_at: string
        }
        Insert: {
          applied_steps_count?: number
          checksum: string
          finished_at?: string | null
          id: string
          logs?: string | null
          migration_name: string
          rolled_back_at?: string | null
          started_at?: string
        }
        Update: {
          applied_steps_count?: number
          checksum?: string
          finished_at?: string | null
          id?: string
          logs?: string | null
          migration_name?: string
          rolled_back_at?: string | null
          started_at?: string
        }
        Relationships: []
      }
      Attendance: {
        Row: {
          attendance_id: string
          class_id: string
          notes: string | null
          status: Database["public"]["Enums"]["AttendanceStatus"]
          student_id: string
          term_id: string
          week: number
        }
        Insert: {
          attendance_id?: string
          class_id: string
          notes?: string | null
          status: Database["public"]["Enums"]["AttendanceStatus"]
          student_id: string
          term_id: string
          week: number
        }
        Update: {
          attendance_id?: string
          class_id?: string
          notes?: string | null
          status?: Database["public"]["Enums"]["AttendanceStatus"]
          student_id?: string
          term_id?: string
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "Attendance_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "ClassTime"
            referencedColumns: ["class_id"]
          },
          {
            foreignKeyName: "Attendance_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "Student"
            referencedColumns: ["student_id"]
          },
          {
            foreignKeyName: "Attendance_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "Term"
            referencedColumns: ["term_id"]
          },
        ]
      }
      ClassTime: {
        Row: {
          active: boolean
          capacity: number | null
          class_id: string
          day_of_week: string
          end_time: string
          offering_id: string
          start_time: string
          tutor_id: string | null
        }
        Insert: {
          active?: boolean
          capacity?: number | null
          class_id?: string
          day_of_week: string
          end_time: string
          offering_id: string
          start_time: string
          tutor_id?: string | null
        }
        Update: {
          active?: boolean
          capacity?: number | null
          class_id?: string
          day_of_week?: string
          end_time?: string
          offering_id?: string
          start_time?: string
          tutor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ClassTime_offering_id_fkey"
            columns: ["offering_id"]
            isOneToOne: false
            referencedRelation: "SubjectOffering"
            referencedColumns: ["subject_id"]
          },
          {
            foreignKeyName: "ClassTime_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "Tutor"
            referencedColumns: ["tutor_id"]
          },
        ]
      }
      Enrolment: {
        Row: {
          class_id: string
          enrolment_date: string
          enrolment_id: string
          status: Database["public"]["Enums"]["EnrolmentStatus"]
          student_id: string
          term_id: string
        }
        Insert: {
          class_id: string
          enrolment_date?: string
          enrolment_id?: string
          status?: Database["public"]["Enums"]["EnrolmentStatus"]
          student_id: string
          term_id: string
        }
        Update: {
          class_id?: string
          enrolment_date?: string
          enrolment_id?: string
          status?: Database["public"]["Enums"]["EnrolmentStatus"]
          student_id?: string
          term_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "Enrolment_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "ClassTime"
            referencedColumns: ["class_id"]
          },
          {
            foreignKeyName: "Enrolment_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "Student"
            referencedColumns: ["student_id"]
          },
          {
            foreignKeyName: "Enrolment_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "Term"
            referencedColumns: ["term_id"]
          },
        ]
      }
      Parent: {
        Row: {
          email: string | null
          first_name: string
          last_name: string
          notes: string | null
          parent_id: string
          parent_mobile: string
        }
        Insert: {
          email?: string | null
          first_name: string
          last_name: string
          notes?: string | null
          parent_id?: string
          parent_mobile: string
        }
        Update: {
          email?: string | null
          first_name?: string
          last_name?: string
          notes?: string | null
          parent_id?: string
          parent_mobile?: string
        }
        Relationships: []
      }
      Payment: {
        Row: {
          credit_count: number
          cash_discount_cents: number
          is_trial_follow_up: boolean
          follow_up_reason: string | null
          amount_due: number
          amount_paid: number
          enrolment_id: string
          follow_up_date: string | null
          notes: string | null
          payment_date: string | null
          trial_start_date: string | null
          trial_end_date: string | null
          payment_id: number
          payment_type: Database["public"]["Enums"]["PaymentType"]
          receipt: string
          status: Database["public"]["Enums"]["PaymentStatus"]
        }
        Insert: {
          credit_count?: number
          cash_discount_cents?: number
          is_trial_follow_up?: boolean
          follow_up_reason?: string | null
          amount_due: number
          amount_paid: number
          enrolment_id: string
          follow_up_date?: string | null
          notes?: string | null
          payment_date?: string | null
          trial_start_date?: string | null
          trial_end_date?: string | null
          payment_id?: number
          payment_type: Database["public"]["Enums"]["PaymentType"]
          receipt: string
          status: Database["public"]["Enums"]["PaymentStatus"]
        }
        Update: {
          credit_count?: number
          cash_discount_cents?: number
          is_trial_follow_up?: boolean
          follow_up_reason?: string | null
          amount_due?: number
          amount_paid?: number
          enrolment_id?: string
          follow_up_date?: string | null
          notes?: string | null
          payment_date?: string | null
          trial_start_date?: string | null
          trial_end_date?: string | null
          payment_id?: number
          payment_type?: Database["public"]["Enums"]["PaymentType"]
          receipt?: string
          status?: Database["public"]["Enums"]["PaymentStatus"]
        }
        Relationships: [
          {
            foreignKeyName: "Payment_enrolment_id_fkey"
            columns: ["enrolment_id"]
            isOneToOne: false
            referencedRelation: "Enrolment"
            referencedColumns: ["enrolment_id"]
          },
        ]
      }
      PaymentFollowUp: {
        Row: {
          is_trial_follow_up: boolean
          follow_up_reason: string | null
          due_date: string
          follow_up_id: number
          is_completed: boolean
          payment_id: number
        }
        Insert: {
          is_trial_follow_up?: boolean
          follow_up_reason?: string | null
          due_date: string
          follow_up_id?: number
          is_completed?: boolean
          payment_id: number
        }
        Update: {
          is_trial_follow_up?: boolean
          follow_up_reason?: string | null
          due_date?: string
          follow_up_id?: number
          is_completed?: boolean
          payment_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "PaymentFollowUp_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "Payment"
            referencedColumns: ["payment_id"]
          },
        ]
      }
      Student: {
        Row: {
          email: string | null
          first_name: string
          gender: Database["public"]["Enums"]["Gender"] | null
          grade_at_school: number
          last_name: string
          location: Database["public"]["Enums"]["Location"]
          notes: string | null
          school: string
          status: Database["public"]["Enums"]["StudentStatus"] | null
          student_id: string
          student_mobile: string
          suburb_of_home: string
        }
        Insert: {
          email?: string | null
          first_name: string
          gender?: Database["public"]["Enums"]["Gender"] | null
          grade_at_school: number
          last_name: string
          location: Database["public"]["Enums"]["Location"]
          notes?: string | null
          school: string
          status?: Database["public"]["Enums"]["StudentStatus"] | null
          student_id?: string
          student_mobile: string
          suburb_of_home: string
        }
        Update: {
          email?: string | null
          first_name?: string
          gender?: Database["public"]["Enums"]["Gender"] | null
          grade_at_school?: number
          last_name?: string
          location?: Database["public"]["Enums"]["Location"]
          notes?: string | null
          school?: string
          status?: Database["public"]["Enums"]["StudentStatus"] | null
          student_id?: string
          student_mobile?: string
          suburb_of_home?: string
        }
        Relationships: []
      }
      StudentParent: {
        Row: {
          parent_id: string
          relationship: string | null
          student_id: string
          student_parent_id: string
        }
        Insert: {
          parent_id: string
          relationship?: string | null
          student_id: string
          student_parent_id?: string
        }
        Update: {
          parent_id?: string
          relationship?: string | null
          student_id?: string
          student_parent_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "StudentParent_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "Parent"
            referencedColumns: ["parent_id"]
          },
          {
            foreignKeyName: "StudentParent_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "Student"
            referencedColumns: ["student_id"]
          },
        ]
      }
      SubjectOffering: {
        Row: {
          grade: number
          location: Database["public"]["Enums"]["Location"]
          price_per_term: number
          subject_id: string
          subject_name: string
          tutorTutor_id: string | null
        }
        Insert: {
          grade: number
          location: Database["public"]["Enums"]["Location"]
          price_per_term: number
          subject_id?: string
          subject_name: string
          tutorTutor_id?: string | null
        }
        Update: {
          grade?: number
          location?: Database["public"]["Enums"]["Location"]
          price_per_term?: number
          subject_id?: string
          subject_name?: string
          tutorTutor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "SubjectOffering_tutorTutor_id_fkey"
            columns: ["tutorTutor_id"]
            isOneToOne: false
            referencedRelation: "Tutor"
            referencedColumns: ["tutor_id"]
          },
        ]
      }
      Term: {
        Row: {
          end_date: string
          name: number
          start_date: string
          term_id: string
          year: number
        }
        Insert: {
          end_date: string
          name: number
          start_date: string
          term_id?: string
          year: number
        }
        Update: {
          end_date?: string
          name?: number
          start_date?: string
          term_id?: string
          year?: number
        }
        Relationships: []
      }
      Tutor: {
        Row: {
          auth_user_id: string | null
          email: string | null
          first_name: string
          last_name: string
          phone: string
          tutor_id: string
        }
        Insert: {
          auth_user_id?: string | null
          email?: string | null
          first_name: string
          last_name: string
          phone: string
          tutor_id?: string
        }
        Update: {
          auth_user_id?: string | null
          email?: string | null
          first_name?: string
          last_name?: string
          phone?: string
          tutor_id?: string
        }
        Relationships: []
      }
      TutorDetails: {
        Row: {
          tutor_id: string
          date_of_birth: string | null
          gender: string | null
          address: string | null
          job: string
          start_date: string | null
          end_date: string | null
          emergency_contact_name: string | null
          emergency_contact_mobile: string | null
          start_hourly_rate: number | null
          tfn: string | null
          account_name: string | null
          bsb: string | null
          account_number: string | null
          super_name: string | null
          super_member_number: string | null
          high_school: string | null
          university_course: string | null
          working_with_children: string | null
          police_check: string | null
          special_skills: string | null
          hsc_subjects: string[]
        }
        Insert: {
          tutor_id: string
          date_of_birth?: string | null
          gender?: string | null
          address?: string | null
          job?: string
          start_date?: string | null
          end_date?: string | null
          emergency_contact_name?: string | null
          emergency_contact_mobile?: string | null
          start_hourly_rate?: number | null
          tfn?: string | null
          account_name?: string | null
          bsb?: string | null
          account_number?: string | null
          super_name?: string | null
          super_member_number?: string | null
          high_school?: string | null
          university_course?: string | null
          working_with_children?: string | null
          police_check?: string | null
          special_skills?: string | null
          hsc_subjects?: string[]
        }
        Update: {
          tutor_id?: string
          date_of_birth?: string | null
          gender?: string | null
          address?: string | null
          job?: string
          start_date?: string | null
          end_date?: string | null
          emergency_contact_name?: string | null
          emergency_contact_mobile?: string | null
          start_hourly_rate?: number | null
          tfn?: string | null
          account_name?: string | null
          bsb?: string | null
          account_number?: string | null
          super_name?: string | null
          super_member_number?: string | null
          high_school?: string | null
          university_course?: string | null
          working_with_children?: string | null
          police_check?: string | null
          special_skills?: string | null
          hsc_subjects?: string[]
        }
        Relationships: [{
          foreignKeyName: "TutorDetails_tutor_id_fkey"
          columns: ["tutor_id"]
          isOneToOne: true
          referencedRelation: "Tutor"
          referencedColumns: ["tutor_id"]
        }]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      reopen_payment_follow_ups: {
        Args: { follow_up_ids: number[] }
        Returns: undefined
      }
      get_teaching_tutors: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Tables"]["Tutor"]["Row"][]
      }
      create_employee: {
        Args: { p_first_name: string; p_last_name: string; p_email: string; p_phone: string; p_details: Json }
        Returns: string
      }
      save_tutor_details: {
        Args: { p_tutor_id: string; p_phone: string; p_details: Json }
        Returns: undefined
      }
      search_students:
        | {
            Args: { search_query: string }
            Returns: {
              email: string
              first_name: string
              last_name: string
              parents: Json
              student_id: string
              student_mobile: string
            }[]
          }
        | {
            Args: {
              search_query: string
              status_filter?: Database["public"]["Enums"]["StudentStatus"]
            }
            Returns: {
              email: string
              first_name: string
              gender: Database["public"]["Enums"]["Gender"]
              grade_at_school: number
              last_name: string
              parents: Json
              recent_enrolments: Json
              recent_term: Json
              school: string
              status: Database["public"]["Enums"]["StudentStatus"]
              student_id: string
              student_mobile: string
            }[]
          }
    }
    Enums: {
      AttendanceStatus: "present" | "absent"
      EnrolmentStatus:
        | "active"
        | "pending"
        | "completed"
        | "cancelled"
        | "unenrolled"
      Gender: "M" | "F"
      Location: "cabramatta_and_canley_vale" | "parramatta" | "online"
      PaymentStatus: "unpaid" | "partial" | "paid"
      PaymentType: "cash" | "bank_transfer" | "other"
      StudentStatus: "active" | "inactive"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      AttendanceStatus: ["present", "absent"],
      EnrolmentStatus: [
        "active",
        "pending",
        "completed",
        "cancelled",
        "unenrolled",
      ],
      Gender: ["M", "F"],
      Location: ["cabramatta_and_canley_vale", "parramatta", "online"],
      PaymentStatus: ["unpaid", "partial", "paid"],
      PaymentType: ["cash", "bank_transfer", "other"],
      StudentStatus: ["active", "inactive"],
    },
  },
} as const
