import { IStudentRepo } from "@/lib/api/adapters/interfaces/people/IStudentRepo";
import {
  UpdateStudentDataParams,
  CreateStudentParams,
  StatusFilter,
} from "../../api/types/person/student";
import { IParentRepo } from "@/lib/api/adapters/interfaces";
import { CreateParentDataParams } from "@/lib/api/types/person/parent";

function StudentService(studentRepo: IStudentRepo, parentRepo: IParentRepo) {
  async function saveParentAsync(studentId: string, data: Partial<CreateParentDataParams>) {
    if (data.parent_id) {
      return await parentRepo.updateParentAsync(data.parent_id, {
        first_name: data.first_name,
        parent_mobile: data.parent_mobile,
        ...(data.email !== undefined ? { email: data.email } : {}),
      });
    }

    if (!data.first_name && !data.parent_mobile && !data.email) return undefined;

    const parent = await parentRepo.createParentAsync({
      first_name: data.first_name ?? "",
      last_name: data.last_name ?? "",
      parent_mobile: data.parent_mobile ?? "",
      email: data.email ?? null,
    });
    await parentRepo.linkParentToStudentAsync(studentId, parent.parent_id);
    return parent;
  }

  async function getStatusesAsync() {
    return await studentRepo.getStatusesAsync();
  }

  async function createStudentAsync(data: CreateStudentParams) {
    const student = await studentRepo.createStudentAsync(data.studentData);
    console.log({ student });

    // TODO: Maybe check if parent exists already
    const parent1 = await saveParentAsync(student.student_id, data.parent1Data);
    const parent2 = data.parent2Data
      ? await saveParentAsync(student.student_id, data.parent2Data)
      : undefined;

    return {
      ...student,
      parent1FullName: parent1?.first_name,
      parent1Mobile: parent1?.parent_mobile,
      parent1Email: parent1?.email,
      parent2FullName: parent2?.first_name,
      parent2Mobile: parent2?.parent_mobile,
      parent2Email: parent2?.email,
    };
  }

  async function updateStudentAsync(id: string, data: UpdateStudentDataParams) {
    const updatedStudent = await studentRepo.updateStudentAsync(id, data);
    console.log({ updatedStudent });

    const updateParent1 = await saveParentAsync(id, data.parent1Data);
    const updatedParent2 = data.parent2Data
      ? await saveParentAsync(id, data.parent2Data)
      : undefined;

    const responseData = {
      ...updatedStudent,
      parent1Id: updateParent1?.parent_id,
      parent1FullName: updateParent1?.first_name,
      parent1Mobile: updateParent1?.parent_mobile,
      parent1Email: updateParent1?.email,
      parent2Id: updatedParent2?.parent_id,
      parent2FullName: updatedParent2?.first_name,
      parent2Mobile: updatedParent2?.parent_mobile,
      parent2Email: updatedParent2?.email,
    };

    return responseData;
  }

  async function getStudentByIdAsync(id: string) {
    // Still okay that parent is fetching is still coupled with Student fetching
    const { parents, ...studentData } = await studentRepo.getStudentByIdAsync(id);
    
    return {
      ...studentData,
      // TODO: CHECK ORDERING OF PARENTS, may need a 'primary' contact flag field
      parent1Id: parents[0]?.parent_id,
      parent1FullName: parents[0]?.first_name,
      parent1Mobile: parents[0]?.parent_mobile,
      parent1Email: parents[0]?.email,
      parent2Id: parents[1]?.parent_id,
      parent2FullName: parents[1]?.first_name,
      parent2Mobile: parents[1]?.parent_mobile,
      parent2Email: parents[1]?.email,
    };
  }

  async function searchStudentsAsync(query: string, statusFilter: StatusFilter | 'all') {
    return await studentRepo.searchStudentsAsync(query, statusFilter);
  }

  async function searchSchoolsAsync(query: string) {
    return await studentRepo.searchSchoolsAsync(query);
  }

  async function searchSuburbsAsync(query: string) {
    return await studentRepo.searchSuburbsAsync(query);
  }

  return {
    getStatusesAsync,
    createStudentAsync,
    updateStudentAsync,
    getStudentByIdAsync,
    searchStudentsAsync,
    searchSchoolsAsync,
    searchSuburbsAsync,
  };
}

export default StudentService;
