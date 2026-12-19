import { IClassRepo, IEnrolmentRepo } from "../api/adapters/interfaces";
import { AttendanceStatus } from "../api/types";
import {
  CreateClassDataParams,
  UpdateClassDataParams,
} from "../api/types/class";

function ClassService(classRepo: IClassRepo, enrolmentRepo: IEnrolmentRepo) {
  async function createClassAsync(data: CreateClassDataParams) {
    return await classRepo.createClassAsync(data);
  }

  async function updateClassAsync(id: string, data: UpdateClassDataParams) {
    return await classRepo.updateClassAsync(id, data);
  }

  async function deleteClassAsync(id: string) {
    return await classRepo.deleteClassAsync(id);
  }

  async function getClassTimesAsync() {
    return await classRepo.getClassTimesAsync();
  }

  async function getClassByIdAsync(classId: string) {
    return await classRepo.getClassByIdAsync(classId);
  }

  async function getEnrolmentsByClassIdAsync(classId: string) {
    return await enrolmentRepo.getEnrolmentsByClassIdAsync(classId);
  }

  async function getAttendanceByStudentAndClassAndTermAsync(studentId: string, classId: string, termId: string) { 
    return await classRepo.getAttendanceByStudentAndClassAndTermAsync(studentId, classId, termId);
  }

async function updateStudentAttendanceInClassAndTermPerWeekAsync(
  studentId: string,
  classId: string,
  termId: string,
  week: number,
  status: AttendanceStatus,
) {
  return await classRepo.updateStudentAttendanceInClassAndTermPerWeekAsync(studentId, classId, termId, week, status );
} 

async function getEnrolmentsWithAttendanceByClassAndTermAsync(classId: string, termId: string, includeStudentDetails = false) {
  return await classRepo.getEnrolmentsWithAttendanceByClassAndTermAsync(classId, termId, includeStudentDetails);
}

  return {
    createClassAsync,
    updateClassAsync,
    deleteClassAsync,
    getClassTimesAsync,
    getClassByIdAsync,
    getEnrolmentsByClassIdAsync,
    getAttendanceByStudentAndClassAndTermAsync,
    updateStudentAttendanceInClassAndTermPerWeekAsync,
    getEnrolmentsWithAttendanceByClassAndTermAsync,
  };
}

export default ClassService;
