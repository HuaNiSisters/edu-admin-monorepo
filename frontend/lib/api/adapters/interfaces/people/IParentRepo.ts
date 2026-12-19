import { ParentInfo } from "@/lib/api/types";
import { CreateParentDataParams, UpdateParentDataParams } from "@/lib/api/types/person/parent";

interface IParentRepo {
  createParentAsync: (
    parentData: CreateParentDataParams,
  ) => Promise<ParentInfo>;

  updateParentAsync: (
    parentId: string,
    parentData: UpdateParentDataParams,
  ) => Promise<ParentInfo>;

  linkParentToStudentAsync: (
    studentId: string,
    parentId: string,
  ) => Promise<void>;
}

export type { IParentRepo };
