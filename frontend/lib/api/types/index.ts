import { Database } from "../../../types/database.types";

type Location = Database["public"]["Enums"]["Location"];
type Gender = Database["public"]["Enums"]["Gender"];
type StudentStatus = Database["public"]["Enums"]["StudentStatus"];
type EnrolmentStatus = Database["public"]["Enums"]["EnrolmentStatus"];

type SubjectOffering = Database["public"]["Tables"]["SubjectOffering"]["Row"];
type Term = Database["public"]["Tables"]["Term"]["Row"];
type Enrolment = Database["public"]["Tables"]["Enrolment"]["Row"];
type ClassTime = Database["public"]["Tables"]["ClassTime"]["Row"];
type ParentInfo = Database["public"]["Tables"]["Parent"]["Row"];
type StudentInfo = Database["public"]["Tables"]["Student"]["Row"];
type EmployeeInfo = Database["public"]["Tables"]["Tutor"]["Row"];
type AttendanceStatus = Database["public"]["Enums"]["AttendanceStatus"];
type Attendance = Database["public"]["Tables"]["Attendance"]["Row"];
type Payment = Database["public"]["Tables"]["Payment"]["Row"];
type PaymentStatus = Database["public"]["Enums"]["PaymentStatus"];
type PaymentType = Database["public"]["Enums"]["PaymentType"];

type StudentWithParents = StudentInfo & {
  is_on_trial?: boolean;
  follow_up_badges?: string[];
  parent1Id: string;
  parent1FullName: string;
  parent1Mobile: string;
  parent1Email?: string | null;
  parent2Id?: string;
  parent2FullName?: string;
  parent2Mobile?: string;
  parent2Email?: string | null;
};

type ClassTimeWithSubjectAndTutor = ClassTime & {
  subject_name?: string;
  grade?: string | null;
  location?: string | null;
  tutor?: string | null;
};

type EnrolmentWithClassAndTerm = Enrolment & {
  ClassTime: ClassTime & {
    SubjectOffering: SubjectOffering;
    Tutor?: Pick<EmployeeInfo, "tutor_id" | "first_name" | "last_name"> | null;
  };
  Term: Term;
}

type PaymentWithDetails = Payment & {
  student_id: string;
  student_name: string;
  student_mobile: string;
  parents: string;
  term_id: string;
  term_label: string;
  term_name: number;
  term_year: number;
  subject_name: string;
  subject_price: number;
  grade: number;
  location: Location;
  day_of_week: string;
  amount_outstanding: number;
};

export type {
  Location,
  Gender,
  StudentStatus,
  EnrolmentStatus,
  SubjectOffering,
  Term,
  Enrolment,
  ClassTime,
  ParentInfo,
  StudentInfo,
  StudentWithParents,
  EmployeeInfo,
  ClassTimeWithSubjectAndTutor,
  EnrolmentWithClassAndTerm,
  AttendanceStatus,
  Attendance,
  Payment,
  PaymentStatus,
  PaymentType,
  PaymentWithDetails,
};
