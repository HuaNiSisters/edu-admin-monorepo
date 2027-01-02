import { Database } from "../../../../types/database.types";
import { ParentInfo, StudentInfo, StudentStatus } from "..";
import { CreateParentDataParams } from "./parent";
import { Term, EnrolmentWithClassAndTerm } from "@/lib/api/types";

type GetStatusesResponse = StudentStatus[];

type CreateStudentDataParams =
  Database["public"]["Tables"]["Student"]["Insert"];
type CreateStudentParams = {
  studentData: CreateStudentDataParams;
  parent1Data: CreateParentDataParams;
  parent2Data?: CreateParentDataParams;
};

type UpdateStudentDataParams = {
  studentData: Partial<Omit<CreateStudentDataParams, "student_id">>;
  parent1Data: Partial<CreateParentDataParams>;
  parent2Data?: Partial<CreateParentDataParams>;
};

type SearchStudentsResponse = {
  student_id: StudentInfo["student_id"];
  first_name: StudentInfo["first_name"];
  last_name: StudentInfo["last_name"];
  email: StudentInfo["email"];
  student_mobile: StudentInfo["student_mobile"];
  gender: StudentInfo["gender"];
  grade_at_school: StudentInfo["grade_at_school"];
  school: StudentInfo["school"];
  status: StudentInfo["status"];
  is_on_trial: boolean;
  follow_up_badges: string[];
  parents: {
    parent_id: ParentInfo["parent_id"];
    first_name: ParentInfo["first_name"];
    parent_mobile: ParentInfo["parent_mobile"];
  }[];
  recent_term: Term | null;
  recent_enrolments: (EnrolmentWithClassAndTerm & {
    latest_payment: {
      amount_paid: number;
      amount_due: number;
      payment_date: string | null;
      notes: string | null;
      status: "unpaid" | "partial" | "paid";
    } | null;
  })[] | null;
}[];

type StudentWithTrialStatus = StudentInfo & {
  parents: ParentInfo[];
  is_on_trial: boolean;
  follow_up_badges: string[];
};

type StatusFilter = StudentStatus;

export type {
  GetStatusesResponse,
  CreateStudentDataParams,
  // CreateParentDataParams,
  CreateStudentParams,
  UpdateStudentDataParams,
  SearchStudentsResponse,
  StudentWithTrialStatus,
  StatusFilter
};
