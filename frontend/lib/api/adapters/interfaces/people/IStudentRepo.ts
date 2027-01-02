import { StudentInfo } from "@/lib/api/types";

import {
  GetStatusesResponse,
  CreateStudentDataParams,
  UpdateStudentDataParams,
  SearchStudentsResponse,
  StudentWithTrialStatus,
  StatusFilter,
} from "@/lib/api/types/person/student";

interface IStudentRepo {
  createStudentAsync: (data: CreateStudentDataParams) => Promise<StudentInfo>;
  updateStudentAsync: (
    id: string,
    data: UpdateStudentDataParams,
  ) => Promise<StudentInfo>;
  getStudentByIdAsync: (id: string) => Promise<StudentWithTrialStatus>;
  searchStudentsAsync: (query: string, statusFilter: StatusFilter | 'all') => Promise<SearchStudentsResponse>;
  searchSchoolsAsync: (query: string) => Promise<string[]>;
  searchSuburbsAsync: (query: string) => Promise<string[]>;
  getStatusesAsync: () => Promise<GetStatusesResponse>;
}

export type { IStudentRepo };
