import { useEffect, useState } from "react";
import { UserRole } from "@/core/userRoles/types";
import { employeeService } from "@/lib/services";
import type { EmployeeInfo } from "@/lib/api/types";

export function useTeachingTutors(role: unknown) {
  const [tutors, setTutors] = useState<EmployeeInfo[]>([]);

  useEffect(() => {
    let cancelled = false;
    setTutors([]);
    if (role === UserRole.Admin || role === UserRole.Receptionist) {
      employeeService.getTutorsAsync().then((data) => {
        if (!cancelled) setTutors(data);
      }).catch((error) => {
        if (!cancelled) console.error("Failed to load teaching tutors", error);
      });
    }
    return () => { cancelled = true; };
  }, [role]);

  return tutors;
}
