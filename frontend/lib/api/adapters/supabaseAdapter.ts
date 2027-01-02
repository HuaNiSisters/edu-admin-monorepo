import { createClient } from "../supabase/client";
import { getCreditValueInCents, getTermFeeInCents } from "@/utils/term-fees";
import { BIOLOGY_TEXTBOOK_FEE_CENTS, getTextbookFeeEnrolmentId } from "@/utils/textbook-fees";
import { Constants } from "../../../types/database.types";

import {
  ICampusRepo,
  IPersonRepo,
  IStudentRepo,
  IParentRepo,
  IEmployeeRepo,
  ISubjectRepo,
  IClassRepo,
  ITermRepo,
  IEnrolmentRepo,
  IPaymentRepo,
} from "@/lib/api/adapters/interfaces";

import {
  AttendanceStatus,
  ClassTime,
  Location,
  ParentInfo,
  Payment,
  PaymentWithDetails,
  StudentInfo,
  SubjectOffering,
  Term,
} from "../types";
import { GetLocationsResponse } from "../types/campus";
import { GetGendersResponse } from "../types/person";
import { GetTutorsResponse } from "../types/person/employee";
import { StudentOwing } from "../types/owing";

import {
  CreateParentDataParams,
  UpdateParentDataParams,
} from "../types/person/parent";

import {
  CreateStudentDataParams,
  GetStatusesResponse,
  SearchStudentsResponse,
  StudentWithTrialStatus,
  StatusFilter,
  UpdateStudentDataParams,
} from "../types/person/student";

import {
  CreateSubjectDataParams,
  GetSubjectOfferingsResponse,
  UpdateSubjectDataParams,
} from "../types/subject";

import {
  CreateClassDataParams,
  GetClassTimesResponse,
  UpdateClassDataParams,
} from "../types/class";

import { CreateTermDataParams, GetTermsResponse, UpdateTermDataParams } from "../types/term";

import { CreateEnrolmentDataParams } from "../types/enrolment";
import {
  CreatePaymentDataParams,
  UpdatePaymentDataParams,
} from "../types/payment";

class SupabaseApiWrapper
  implements
    IPersonRepo,
    IStudentRepo,
    IParentRepo,
    IEmployeeRepo,
    ISubjectRepo,
    ITermRepo,
    IClassRepo,
    IEnrolmentRepo,
    IPaymentRepo,
    ICampusRepo
{
  private supabase: ReturnType<typeof createClient>;

  constructor() {
    this.supabase = createClient();
  }

  private async getStudentFollowUpBadgesAsync(
    studentIds: string[],
  ): Promise<Map<string, { isOnTrial: boolean; labels: string[] }>> {
    if (studentIds.length === 0) return new Map();

    const requestedIds = [...new Set(studentIds)];
    const badges = new Map<string, { isOnTrial: boolean; labels: string[] }>();
    const pageSize = 1000;
    let offset = 0;

    while (true) {
      const { data, error } = await this.supabase
        .from("PaymentFollowUp")
        .select(
          "follow_up_id, is_trial_follow_up, follow_up_reason, Payment!inner(Enrolment!inner(student_id))",
        )
        .eq("is_completed", false)
        .filter("Payment.Enrolment.student_id", "in", `(${requestedIds.join(",")})`)
        .order("follow_up_id", { ascending: false })
        .range(offset, offset + pageSize - 1)
        .overrideTypes<{ follow_up_id: number; is_trial_follow_up: boolean; follow_up_reason: string | null;
          Payment: { Enrolment: { student_id: string } | null } | null }[], { merge: false }>();

      if (error) {
        throw new Error("Failed to fetch student follow-ups: " + error.message);
      }

      const payments = data ?? [];
      for (const followUp of payments) {
        const studentId = followUp.Payment?.Enrolment?.student_id;
        if (!studentId) continue;
        const badge = badges.get(studentId) ?? { isOnTrial: false, labels: [] };
        const label = followUp.is_trial_follow_up ? "5-week trial" : followUp.follow_up_reason?.trim();
        if (followUp.is_trial_follow_up) badge.isOnTrial = true;
        if (label && !badge.labels.includes(label)) badge.labels.push(label);
        badges.set(studentId, badge);
      }

      if (payments.length < pageSize) {
        break;
      }
      offset += pageSize;
    }

    return badges;
  }

  private mapPaymentWithDetails(row: unknown): PaymentWithDetails {
    const payment = row as {
      payment_id: number;
      enrolment_id: string;
      amount_due: number;
      amount_paid: number;
      credit_count: number;
      cash_discount_cents: number;
      payment_date: string | null;
      follow_up_date: string | null;
      is_trial_follow_up: boolean;
      trial_start_date: string | null;
      trial_end_date: string | null;
      follow_up_reason: string | null;
      payment_type: PaymentWithDetails["payment_type"];
      status: PaymentWithDetails["status"];
      receipt: string;
      notes: string | null;
      Enrolment: {
        Student: {
          student_id: string;
          first_name: string;
          last_name: string;
          student_mobile: string;
          parents:
            | {
                Parent: {
                  first_name: string;
                  last_name: string;
                  parent_mobile: string;
                } | null;
              }[]
            | null;
        } | null;
        Term: {
          term_id: string;
          name: number;
          year: number;
        } | null;
        ClassTime: {
          day_of_week: string;
          SubjectOffering: {
            subject_name: string;
            grade: number;
            location: Location;
            price_per_term: number;
          } | null;
        } | null;
      } | null;
    };

    const enrolment = payment.Enrolment;
    const student = enrolment?.Student;
    const term = enrolment?.Term;
    const classTime = enrolment?.ClassTime;
    const subjectOffering = classTime?.SubjectOffering;
    const amountDue = Number(payment.amount_due ?? 0);
    const amountPaid = Number(payment.amount_paid ?? 0);

    return {
      payment_id: payment.payment_id,
      enrolment_id: payment.enrolment_id,
      amount_due: amountDue,
      amount_paid: amountPaid,
      credit_count: payment.credit_count ?? 0,
      cash_discount_cents: payment.cash_discount_cents ?? 0,
      payment_date: payment.payment_date,
      follow_up_date: payment.follow_up_date,
      is_trial_follow_up: payment.is_trial_follow_up,
      trial_start_date: payment.trial_start_date,
      trial_end_date: payment.trial_end_date,
      follow_up_reason: payment.follow_up_reason,
      payment_type: payment.payment_type,
      status: payment.status,
      receipt: payment.receipt,
      notes: payment.notes,
      student_id: student?.student_id ?? "",
      student_name: student
        ? `${student.first_name} ${student.last_name}`.trim()
        : "Unknown student",
      student_mobile: student?.student_mobile ?? "",
      parents:
        student?.parents
          ?.flatMap((parentLink) =>
            parentLink.Parent ? [parentLink.Parent] : [],
          )
          .map(
            (parent) =>
              `${parent.first_name} ${parent.last_name}: ${parent.parent_mobile}`,
          )
          .join("\n") ?? "",
      term_id: term?.term_id ?? "",
      term_label: term ? `Term ${term.name} ${term.year}` : "Unknown term",
      term_name: term?.name ?? 0,
      term_year: term?.year ?? 0,
      subject_name: subjectOffering?.subject_name ?? "",
      subject_price: Number(subjectOffering?.price_per_term ?? 0),
      grade: subjectOffering?.grade ?? 0,
      location: subjectOffering?.location ?? "online",
      day_of_week: classTime?.day_of_week ?? "",
      amount_outstanding: amountDue - amountPaid,
    };
  }

  private async generateAttendance(
    studentId: string,
    classId: string,
    termId: string
  ) {
    const attendanceRows = Array.from({ length: 10 }, (_, i) => ({
      student_id: studentId,
      class_id: classId,
      term_id: termId,
      week: i + 1,
      status: "absent" as AttendanceStatus,
    }));

    const { error } = await this.supabase
      .from("Attendance")
      .upsert(attendanceRows);

    if (error) {
      throw new Error("Failed to generate attendance: " + error.message);
    }
  }

  // ─── Subjects ────────────────────────────────────────────────────────────────

  async createSubjectAsync(
    data: CreateSubjectDataParams,
  ): Promise<SubjectOffering> {
    console.log({ createSubjectData: data });
    const { data: responseData } = await this.supabase
      .from("SubjectOffering")
      .insert(data)
      .select()
      .single();
    return responseData;
  }

  async updateSubjectAsync(
    id: string,
    data: UpdateSubjectDataParams,
  ): Promise<SubjectOffering> {
    const { data: responseData } = await this.supabase
      .from("SubjectOffering")
      .update(data)
      .eq("subject_id", id)
      .select()
      .single();
    return responseData;
  }

  async getSubjectOfferingsAsync(): Promise<GetSubjectOfferingsResponse> {
    const { data: responseData, error } = await this.supabase
      .from("SubjectOffering")
      .select(
        "subject_id, subject_name, grade, location, price_per_term, tutorTutor_id",
      )
      .order("subject_name", { ascending: true });

    if (error) throw error;
    return responseData;
  }

  // ─── Classes ─────────────────────────────────────────────────────────────────

  async createClassAsync(data: CreateClassDataParams): Promise<ClassTime> {
    console.log({ createClassData: data });
    const { data: responseData, error } = await this.supabase
      .from("ClassTime")
      .insert(data)
      .select()
      .single();

    if (error) throw new Error("Failed to create class: " + error.message);
    return responseData;
  }

  async updateClassAsync(
    id: string,
    data: UpdateClassDataParams,
  ): Promise<ClassTime> {
    const { data: responseData, error } = await this.supabase
      .from("ClassTime")
      .update(data)
      .eq("class_id", id)
      .select()
      .single();

    if (error) throw new Error("Failed to update class: " + error.message);
    return responseData;
  }

  async deleteClassAsync(id: string): Promise<void> {
    const { error } = await this.supabase
      .from("ClassTime")
      .delete()
      .eq("class_id", id);

    if (error) throw new Error("Failed to delete class: " + error.message);
  }

  async getClassTimesAsync(): Promise<GetClassTimesResponse> {
    const { data: responseData, error } = await this.supabase
      .from("ClassTime")
      .select(
        `
      *,
      subject_offering:SubjectOffering (
        subject_name,
        grade,
        location
      ),
      tutor:Tutor (
        first_name,
        last_name
      )
    `,
      )
      .order("day_of_week", { ascending: true });

    if (error) throw new Error("Failed to fetch classes: " + error.message);

    return (responseData ?? []).map((row) => {
      const { subject_offering, tutor, ...rest } = row as typeof row & {
        subject_offering: {
          subject_name: string;
          grade: string | null;
          location: string | null;
        } | null;
        tutor: { first_name: string; last_name: string } | null;
      };
      return {
        ...rest,
        subject_name: subject_offering?.subject_name,
        grade: subject_offering?.grade,
        location: subject_offering?.location,
        tutor: tutor ? `${tutor.first_name} ${tutor.last_name}` : null,
      };
    });
  }

async getClassByIdAsync(classId: string) {
  const { data: responseData, error } = await this.supabase
    .from("ClassTime")
    .select(
      `
      *,
      subject_offering:SubjectOffering (
        subject_name,
        grade,
        location
      ),
      tutor:Tutor (
        first_name,
        last_name
      )
    `,
    )
    .eq("class_id", classId)
    .single();

  if (error) throw new Error("Failed to fetch class: " + error.message);

  const { subject_offering, tutor, ...rest } = responseData as typeof responseData & {
    subject_offering: {
      subject_name: string;
      grade: string | null;
      location: string | null;
    } | null;
    tutor: { first_name: string; last_name: string } | null;
  };

  return {
    ...rest,
    subject_name: subject_offering?.subject_name,
    grade: subject_offering?.grade,
    location: subject_offering?.location,
    tutor: tutor ? `${tutor.first_name} ${tutor.last_name}` : null,
  };
}

async getAttendanceByStudentAndClassAndTermAsync(studentId: string, classId: string, termId: string) {
  const { data, error } = await this.supabase
    .from("Attendance")
    .select("attendance_id, student_id, class_id, term_id, week, status, notes")
    .eq("student_id", studentId)
    .eq("class_id", classId)
    .eq("term_id", termId)
    .order("week", { ascending: true });

  if (error) throw new Error("Failed to fetch attendance: " + error.message);
  return data ?? [];
}

async updateStudentAttendanceInClassAndTermPerWeekAsync(studentId: string, classId: string, termId: string, week: number, attendanceStatus: AttendanceStatus ) {
  const { error } = await this.supabase
      .from("Attendance")
      .upsert(
        { student_id: studentId, class_id: classId, term_id: termId, week, status: attendanceStatus },
        { onConflict: "student_id,class_id,term_id,week" },
      )

  if (error) {
    throw new Error("Failed to update attendance: " + error.message);
  }
}

async getEnrolmentsWithAttendanceByClassAndTermAsync(classId: string, termId: string, includeStudentDetails = false) {
  const studentFields = includeStudentDetails
    ? `student_id, first_name, last_name, gender, student_mobile, school,
       parents:StudentParent (Parent (first_name, last_name, parent_mobile))`
    : "student_id, first_name, last_name, gender";
  const { data, error } = await this.supabase
    .from("Enrolment")
    .select(`student_id, Student (${studentFields})`)
    .eq("class_id", classId)
    .eq("term_id", termId);

  if (error) throw new Error("Failed to fetch enrolments with attendance: " + error.message);

  const rows = await Promise.all(
    (data ?? []).map(async (row) => {
      const student = row.Student as unknown as {
        student_id: string;
        first_name: string;
        last_name: string;
        gender: string | null;
        student_mobile?: string;
        school?: string;
        parents?: {
          Parent: {
            first_name: string;
            last_name: string;
            parent_mobile: string;
          } | {
            first_name: string;
            last_name: string;
            parent_mobile: string;
          }[] | null;
        }[];
      };
      const first = <T,>(relation: T | T[] | null | undefined): T | undefined =>
        Array.isArray(relation) ? relation[0] : relation ?? undefined;
      const parents = (student.parents ?? []).flatMap((link) => {
        const parent = first(link.Parent);
        return parent ? [{
          firstName: parent.first_name,
          lastName: parent.last_name,
          mobile: parent.parent_mobile,
        }] : [];
      });

      const { data: attendanceData, error: attendanceError } = await this.supabase
        .from("Attendance")
        .select("attendance_id, week, status, notes, term_id, class_id, student_id")
        .eq("student_id", student.student_id)
        .eq("class_id", classId)
        .eq("term_id", termId)
        .order("week", { ascending: true });

      if (attendanceError) throw new Error("Failed to fetch attendance: " + attendanceError.message);

      return {
        studentId: student.student_id,
        firstName: student.first_name,
        lastName: student.last_name,
        gender: student.gender,
        studentMobile: student.student_mobile ?? "",
        school: student.school ?? "",
        parents,
        attendanceRecords: attendanceData ?? [],
      };
    })
  );

  // Dedupe by studentId
  return rows.filter((r, i, self) => i === self.findIndex((s) => s.studentId === r.studentId));
}

  // ─── Parents ────────────────────────────────────────────────────────────────

  async getParentAsync(parentId: string) {
    const { data: responseData, error } = await this.supabase
      .from("Parent")
      .select()
      .eq("parent_id", parentId)
      .single();

    if (error) throw new Error("Failed to fetch parent: " + error.message);
    return responseData;
  }

  async createParentAsync(data: CreateParentDataParams) {
    const { parent_id, ...parentData } = data;
    const { data: responseData, error } = await this.supabase
      .from("Parent")
      .insert(parent_id ? data : parentData)
      .select()
      .single();

    if (!!error) {
      throw new Error("Failed to create parent: " + error.message);
    }

    return responseData;
  }

  async updateParentAsync(
    parentId: string,
    parentData: UpdateParentDataParams,
  ) {
    const { data: responseData, error } = await this.supabase
      .from("Parent")
      .update(parentData)
      .eq("parent_id", parentId)
      .select()
      .single();
    if (error) throw new Error("Failed to update parent: " + error.message);
    return responseData;
  }

  async linkParentToStudentAsync(student_id: string, parent_id: string) {
    const { error } = await this.supabase
      .from("StudentParent")
      .insert({ student_id, parent_id });

    if (!!error) {
      throw new Error("Failed to link parent to student: " + error.message);
    }

  }

  // ─── Students ────────────────────────────────────────────────────────────────

  async createStudentAsync(
    data: CreateStudentDataParams,
  ): Promise<StudentInfo> {
    console.log({ createStudentData: data });
    const { data: createStudentResponse, error: createStudentError } =
      await this.supabase.from("Student").insert(data).select().single();
    if (!!createStudentError) {
      throw new Error(
        "Failed to create student: " + createStudentError.message,
      );
    }

    return createStudentResponse;
  }

  async getStudentByIdAsync(
    id: string,
  ): Promise<StudentWithTrialStatus> {
    const { data: getStudentParentData, error: getStudentParentError } =
      await this.supabase
        .from("Student")
        .select(
          `
            *,
            parents:StudentParent (
              student_parent_id,
              Parent (
                parent_id,
                first_name,
                parent_mobile,
                email
              )
            )
          `,
        )
        .eq("student_id", id)
        .single();
    if (!!getStudentParentError) {
      throw new Error(getStudentParentError.message);
    }

    const studentParentDataNormalised = {
      ...getStudentParentData,
      parents:
        [...(getStudentParentData?.parents ?? [])].sort(
          (a, b) => a.student_parent_id.localeCompare(b.student_parent_id),
        ).map(
          (p: { Parent: ParentInfo }) => p.Parent,
        ) ?? [],
    };
    const badges = await this.getStudentFollowUpBadgesAsync([id]);
    return {
      ...studentParentDataNormalised,
      is_on_trial: badges.get(id)?.isOnTrial ?? false,
      follow_up_badges: badges.get(id)?.labels ?? [],
    };
  }

  async updateStudentAsync(
    id: string,
    data: UpdateStudentDataParams,
  ): Promise<StudentInfo> {
    const { data: updateStudentResponse, error: updateStudentError } =
      await this.supabase
        .from("Student")
        .update(data.studentData)
        .eq("student_id", id)
        .select()
        .single();

    if (!!updateStudentError) {
      throw new Error(
        "Failed to update student: " + updateStudentError.message,
      );
    }

    console.log({ updateStudentResponse });
    return updateStudentResponse;
  }

  async searchSchoolsAsync(query: string): Promise<string[]> {
    return this.searchStudentFieldValuesAsync(query, "school");
  }

  async searchSuburbsAsync(query: string): Promise<string[]> {
    return this.searchStudentFieldValuesAsync(query, "suburb_of_home");
  }

  private async searchStudentFieldValuesAsync(query: string, field: "school" | "suburb_of_home"): Promise<string[]> {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (query.trim().length < 3 || !tokens.length) return [];

    const matches = new Map<string, string>();
    const pageSize = 500;
    for (let offset = 0; matches.size < 10; offset += pageSize) {
      let request = this.supabase.from("Student").select("school, suburb_of_home, student_id")
        .order(field).order("student_id");
      // Match each search word anywhere in the value, as in student search.
      for (const token of tokens) {
        const escaped = token.replace(/[\\%_]/g, "\\$&");
        request = request.ilike(field, `%${escaped}%`);
      }
      const { data, error } = await request.range(offset, offset + pageSize - 1);
      if (error) throw new Error(error.message);
      const rows = data ?? [];
      for (const row of rows) {
        const value = row[field]?.trim();
        if (value && !matches.has(value.toLowerCase())) matches.set(value.toLowerCase(), value);
        if (matches.size === 10) break;
      }
      if (rows.length < pageSize) break;
    }
    return [...matches.values()];
  }

  async searchStudentsAsync(query: string, statusFilter: StatusFilter | 'all'): Promise<SearchStudentsResponse> {
    const { data: searchStudentsResult, error: searchStudentsError } =
      await this.supabase.rpc("search_students", { search_query: query, status_filter: statusFilter === "all" ? null : statusFilter});

    if (searchStudentsError) {
      throw new Error(searchStudentsError.message);
    }

    const students = (searchStudentsResult ?? []) as Omit<
      SearchStudentsResponse[number],
      "is_on_trial" | "follow_up_badges"
    >[];
    const badges = await this.getStudentFollowUpBadgesAsync(
      students.map((student) => student.student_id),
    );

    return students.map((student) => ({
      ...student,
      is_on_trial: badges.get(student.student_id)?.isOnTrial ?? false,
      follow_up_badges: badges.get(student.student_id)?.labels ?? [],
    }));
  }

  // --- Tutors (Employees) ---
  async getTutorsAsync(): Promise<GetTutorsResponse> {
    const { data, error } = await this.supabase.rpc("get_teaching_tutors");
    if (error) throw error;
    return data ?? [];
  }

  async getEmployeesAsync(): Promise<GetTutorsResponse> {
    const { data: responseData, error } = await this.supabase
      .from("Tutor")
      .select("tutor_id, first_name, last_name, email, phone, auth_user_id")
      .order("first_name", { ascending: true });

    if (error) throw error;
    return responseData;
  }

  // ─── Lookups ─────────────────────────────────────────────────────────────────

  async getLocationsAsync(): Promise<GetLocationsResponse> {
    return Object.values(Constants.public.Enums.Location);
  }

  async getStatusesAsync(): Promise<GetStatusesResponse> {
    return Object.values(Constants.public.Enums.StudentStatus);
  }

  async getGendersAsync(): Promise<GetGendersResponse> {
    return Object.values(Constants.public.Enums.Gender);
  }

  // --- Payments --------------------------------------
  async getPaymentTypesAsync() {
    return Object.values(Constants.public.Enums.PaymentType);
  }

  async getPaymentStatusesAsync() {
    return Object.values(Constants.public.Enums.PaymentStatus);
  }

  async getPaymentsAsync(): Promise<PaymentWithDetails[]> {
    const { data: responseData, error } = await this.supabase
      .from("Payment")
      .select(
        `
        payment_id,
        enrolment_id,
        amount_due,
        amount_paid,
        credit_count,
        cash_discount_cents,
        payment_date,
        follow_up_date,
        is_trial_follow_up,
        trial_start_date,
        trial_end_date,
        follow_up_reason,
        payment_type,
        status,
        receipt,
        notes,
        Enrolment (
          enrolment_id,
          Student (
            student_id,
            first_name,
            last_name,
            student_mobile,
            parents:StudentParent (
              Parent (
                first_name,
                last_name,
                parent_mobile
              )
            )
          ),
          Term (
            term_id,
            name,
            year
          ),
          ClassTime (
            day_of_week,
            SubjectOffering (
              subject_name,
              grade,
              location,
              price_per_term
            )
          )
        )
      `,
      )
      .order("payment_date", { ascending: false, nullsFirst: false })
      .order("payment_id", { ascending: false });

    if (error) throw new Error("Failed to fetch payments: " + error.message);

    return (responseData ?? []).map((row) => this.mapPaymentWithDetails(row));
  }

  async getStudentOwingsAsync(): Promise<StudentOwing[]> {
    const { data: responseData, error } = await this.supabase
      .from("Enrolment")
      .select(
        `
        enrolment_id,
        class_id,
        status,
        Payment (amount_paid, cash_discount_cents, credit_count),
        Student (
          student_id,
          first_name,
          last_name,
          student_mobile,
          parents:StudentParent (Parent (first_name, last_name, parent_mobile))
        ),
        Term (term_id, name, year, start_date, end_date),
        ClassTime (
          day_of_week,
          start_time,
          Tutor (first_name, last_name),
          SubjectOffering (subject_name, grade, location, price_per_term)
        )
      `,
      )
      .eq("status", "active");

    if (error) throw new Error("Failed to fetch student owings: " + error.message);

    const first = <T,>(relation: T | T[] | null | undefined): T | undefined =>
      Array.isArray(relation) ? relation[0] : relation ?? undefined;
    const normalizeSubject = (subject: string) => {
      const normalized = subject.trim().toLowerCase();
      return normalized === "mathematics" ? "maths" : normalized;
    };

    const owingGroups = new Map<string, Array<{
      owing: Omit<StudentOwing, "breakdown">;
      termPrice: number;
      amountPaid: number;
      cashDiscountCents: number;
      creditCents: number;
      classId: string;
      termNumber: number;
    }>>();

    for (const enrolment of responseData ?? []) {
      const student = first(enrolment.Student);
      const term = first(enrolment.Term);
      const classTime = first(enrolment.ClassTime);
      const offering = first(classTime?.SubjectOffering);
      const tutor = first(classTime?.Tutor);
      if (!student || !term || !classTime || !offering) continue;

      const amountPaid = (enrolment.Payment ?? []).reduce(
        (total, payment) => total + Number(payment.amount_paid ?? 0),
        0,
      );
      const cashDiscountCents = (enrolment.Payment ?? []).reduce(
        (total, payment) => total + Number(payment.cash_discount_cents ?? 0), 0,
      );
      const termPrice = getTermFeeInCents(Number(offering.price_per_term ?? 0), term.name) / 100;
      const creditCents = getCreditValueInCents(
        Number(offering.price_per_term ?? 0), term.name,
        (enrolment.Payment ?? []).reduce((total, payment) => total + Number(payment.credit_count ?? 0), 0),
      );
      const parents = (student?.parents ?? []).flatMap((parentLink) => {
        const parent = first(parentLink.Parent);
        return parent
          ? [{
              name: `${parent.first_name} ${parent.last_name}`.trim(),
              first_name: parent.first_name,
              last_name: parent.last_name,
              phone: parent.parent_mobile,
            }]
          : [];
      });

      const owing: Omit<StudentOwing, "breakdown"> = {
        enrolment_id: enrolment.enrolment_id,
        amount_outstanding: 0,
        student_id: student.student_id,
        student_name: `${student.first_name} ${student.last_name}`.trim(),
        student_first_name: student.first_name,
        student_last_name: student.last_name,
        student_mobile: student.student_mobile,
        parents,
        term_id: term.term_id,
        term_name: term.name,
        term_year: term.year,
        term_label: `Term ${term.name} ${term.year}`,
        term_start_date: term.start_date,
        term_end_date: term.end_date,
        subject_name: offering.subject_name,
        grade: offering.grade,
        location: offering.location,
        day_of_week: classTime.day_of_week,
        start_time: classTime.start_time,
        tutor: tutor ? `${tutor.first_name} ${tutor.last_name}`.trim() : "",
        sent_templates: [],
      };
      const key = JSON.stringify([student.student_id, term.term_id]);
      const group = owingGroups.get(key) ?? [];
      group.push({ owing, termPrice, amountPaid, cashDiscountCents, creditCents, classId: enrolment.class_id, termNumber: term.name });
      owingGroups.set(key, group);
    }

    return [...owingGroups.values()].flatMap((group) => {
      // Discounts are based on distinct subjects for this student and term.
      const subjects = new Set(
        group.map(({ owing }) => normalizeSubject(owing.subject_name)),
      );
      const hasMathsEnglishScience = ["maths", "english", "science"].every(
        (subject) => subjects.has(subject),
      );
      const subjectDiscount = hasMathsEnglishScience
        ? 150
        : subjects.size === 2
          ? 50
          : 0;
      const cashDiscount = group.reduce((total, item) => total + item.cashDiscountCents, 0) / 100;
      const discount = subjectDiscount + cashDiscount;
      const creditCents = group.reduce((total, item) => total + item.creditCents, 0);
      const textbookClassId = getTextbookFeeEnrolmentId(group[0]?.termNumber ?? 0, group.map(({ owing, classId }) => ({
        id: classId, grade: owing.grade, subjectName: owing.subject_name, location: owing.location,
      })));
      const textbookFee = textbookClassId ? BIOLOGY_TEXTBOOK_FEE_CENTS / 100 : 0;
      const cents = (amount: number) => Math.round(amount * 100);
      const breakdown = {
        classes: group.map(({ owing, termPrice, classId }) => ({
          grade: owing.grade,
          subject_name: owing.subject_name,
          fee_cents: cents(termPrice) + (classId === textbookClassId ? BIOLOGY_TEXTBOOK_FEE_CENTS : 0),
          textbook_fee_cents: classId === textbookClassId ? BIOLOGY_TEXTBOOK_FEE_CENTS : 0,
        })),
        discount_cents: cents(discount),
        credit_cents: creditCents,
        textbook_fee_cents: cents(textbookFee),
        paid_cents: group.reduce((total, { amountPaid }) => total + cents(amountPaid), 0),
        balance_cents: 0,
      };
      const eligibleBalances = group.map(
        ({ termPrice, amountPaid, creditCents, cashDiscountCents, classId }) =>
          Math.max(
            0,
            cents(termPrice + (classId === textbookClassId ? textbookFee : 0) - amountPaid) - creditCents - cashDiscountCents,
          ),
      );
      const totalBalanceCents = Math.max(
        0,
        cents(
          group.reduce(
            (total, { termPrice, amountPaid }) => total + termPrice - amountPaid,
            0,
          ) +
            textbookFee -
            discount - creditCents / 100,
        ),
      );
      breakdown.balance_cents = totalBalanceCents;
      const availableBalanceCents = eligibleBalances.reduce(
        (total, balance) => total + balance,
        0,
      );

      if (totalBalanceCents <= 0 || availableBalanceCents <= 0) return [];

      const positiveBalanceIndexes = eligibleBalances.flatMap((balance, index) =>
        balance > 0 ? [index] : [],
      );
      let remainingCents = totalBalanceCents;
      const allocatedBalances = eligibleBalances.map(() => 0);
      positiveBalanceIndexes.forEach((index, position) => {
        const balanceCents = eligibleBalances[index] ?? 0;
        const allocatedCents =
          position === positiveBalanceIndexes.length - 1
            ? remainingCents
            : Math.floor(
                (totalBalanceCents * balanceCents) / availableBalanceCents,
              );
        allocatedBalances[index] = allocatedCents;
        remainingCents -= allocatedCents;
      });

      return group.flatMap(({ owing }, index) => {
        const allocatedCents = allocatedBalances[index] ?? 0;
        return allocatedCents > 0
          ? [{ ...owing, breakdown, amount_outstanding: allocatedCents / 100 }]
          : [];
      });
    });
  }

  async getPaymentsByStudentIdAsync(
    studentId: string,
  ): Promise<PaymentWithDetails[]> {
    const { data: responseData, error } = await this.supabase
      .from("Payment")
      .select(
        `
        payment_id,
        enrolment_id,
        amount_due,
        amount_paid,
        credit_count,
        cash_discount_cents,
        payment_date,
        follow_up_date,
        is_trial_follow_up,
        trial_start_date,
        trial_end_date,
        follow_up_reason,
        payment_type,
        status,
        receipt,
        notes,
        Enrolment!inner (
          enrolment_id,
          student_id,
          Student (
            student_id,
            first_name,
            last_name,
            student_mobile,
            parents:StudentParent (
              Parent (
                first_name,
                last_name,
                parent_mobile
              )
            )
          ),
          Term (
            term_id,
            name,
            year
          ),
          ClassTime (
            day_of_week,
            SubjectOffering (
              subject_name,
              grade,
              location,
              price_per_term
            )
          )
        )
      `,
      )
      .eq("Enrolment.student_id", studentId)
      .order("payment_date", { ascending: false, nullsFirst: false })
      .order("payment_id", { ascending: false });

    if (error) throw new Error("Failed to fetch payments: " + error.message);

    return (responseData ?? []).map((row) => this.mapPaymentWithDetails(row));
  }

  async createPaymentAsync(
    data: CreatePaymentDataParams,
  ): Promise<Payment> {
    const { data: responseData, error } = await this.supabase
      .from("Payment")
      .insert(data)
      .select()
      .single();

    if (error) throw new Error("Failed to create payment: " + error.message);
    return responseData;
  }

  async createPaymentsAsync(
    data: CreatePaymentDataParams[],
  ): Promise<Payment[]> {
    const { data: responseData, error } = await this.supabase
      .from("Payment")
      .insert(data)
      .select();

    if (error) throw new Error("Failed to create payments: " + error.message);
    return responseData ?? [];
  }

  async updatePaymentAsync(
    paymentId: number,
    data: UpdatePaymentDataParams,
  ): Promise<Payment> {
    const { data: responseData, error } = await this.supabase
      .from("Payment")
      .update(data)
      .eq("payment_id", paymentId)
      .select()
      .single();

    if (error) throw new Error("Failed to update payment: " + error.message);
    return responseData;
  }

  async deletePaymentAsync(paymentId: number): Promise<void> {
    const { error } = await this.supabase
      .from("Payment")
      .delete()
      .eq("payment_id", paymentId);

    if (error) throw new Error("Failed to delete payment: " + error.message);
  }

  async deletePaymentsAsync(paymentIds: number[]): Promise<void> {
    const { error } = await this.supabase
      .from("Payment")
      .delete()
      .in("payment_id", paymentIds);

    if (error) throw new Error("Failed to delete payments: " + error.message);
  }

  // --- Terms --------------------------------------
  async getTermsAsync(): Promise<GetTermsResponse> {
    const { data: responseData, error } = await this.supabase
      .from("Term")
      .select("*")
      .order("start_date", { ascending: true });
    if (error) throw error;
    return responseData;
  }

  async createTermAsync(data: CreateTermDataParams): Promise<Term> {
    console.log({ createTermData: data });
    const { data: responseData, error } = await this.supabase
      .from("Term")
      .insert(data)
      .select()
      .single();
    // console.log({ createTermResponse: responseData, createTermError: error });
    if (error) throw new Error("Failed to create term: " + error.message);
    return responseData;
  }

  async updateTermAsync(termId: string, data: UpdateTermDataParams): Promise<Term> {
    const { data: responseData, error } = await this.supabase
      .from("Term")
      .update(data)
      .eq("term_id", termId)
      .select()
      .single();
    if (error) throw new Error("Failed to update term: " + error.message);
    return responseData;
  }

  /**
   * Enrolments
   */
  async createEnrolmentAsync(data: CreateEnrolmentDataParams) {
    const { student_id, class_id, term_id, enrolment_date, status } = data;

    const { data: responseData, error } = await this.supabase
      .from("Enrolment")
      .insert({
        student_id,
        class_id,
        term_id,
        enrolment_date,
        status,
      })
      .select()
      .single();

    if (error) throw new Error("Failed to create enrolment: " + error.message);

    // TODO: to generate attendance for future terms, assuming student remains enrolled
    // 1. Get current term
    // 2. Generate for CURRENT term
    await this.generateAttendance(student_id, class_id, term_id);

    // 3. Find FUTURE terms
    // 4. Only create attendance if enrolment exists

    return responseData;
  }

  async getEnrolmentsByStudentIdAsync(studentId: string) {
    const { data: responseData, error } = await this.supabase
      .from("Enrolment")
      .select("*, Term(*), ClassTime(*, SubjectOffering(*), Tutor(*))")
      .eq("student_id", studentId);
    if (error) throw new Error("Failed to fetch enrolments: " + error.message);
    return responseData;
  }

  async getEnrolmentsByClassIdAsync(classId: string) {
    const { data: responseData, error } = await this.supabase
      .from("Enrolment")
      .select("*")
      .eq("class_id", classId);
    if (error) throw new Error("Failed to fetch enrolments: " + error.message);
    return responseData;
  }

  async deleteEnrolmentAsync(enrolmentId: string): Promise<void> {
    const { error } = await this.supabase
      .from("Enrolment")
      .delete()
      .eq("enrolment_id", enrolmentId);

    if (error) throw new Error("Failed to delete enrolment: " + error.message);
  }

  async updateEnrolmentDateAsync(
    enrolmentId: string,
    enrolmentDate: string,
  ) {
    const { data: responseData, error } = await this.supabase
      .from("Enrolment")
      .update({ enrolment_date: enrolmentDate })
      .eq("enrolment_id", enrolmentId)
      .select()
      .single();
    if (error) throw new Error("Failed to update enrolment: " + error.message);
    return responseData;
  }
}

export default SupabaseApiWrapper;
