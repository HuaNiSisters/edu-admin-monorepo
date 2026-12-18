import type { Enquiry } from "@/lib/api/types/enquiry";

type StaffIdentity = {
  first_name: string;
  last_name: string;
  email: string | null;
  auth_user_id: string | null;
};

const normalise = (value: string) => value.trim().toLowerCase();
const isAccountIdentifier = (value: string) =>
  value.includes("@") || /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);

export function needsCreatorLookup(enquiry: Enquiry) {
  return isAccountIdentifier(enquiry.created_by.trim());
}

export function addEnquiryCreatorNames(
  enquiries: Enquiry[],
  staff: StaffIdentity[],
): Enquiry[] {
  const names = new Map<string, string>();
  for (const employee of staff) {
    const name = [employee.first_name, employee.last_name].map(part => part.trim()).filter(Boolean).join(" ");
    if (!name) continue;
    if (employee.email) names.set(normalise(employee.email), name);
    if (employee.auth_user_id) names.set(normalise(employee.auth_user_id), name);
  }

  return enquiries.map(enquiry => {
    const creator = enquiry.created_by.trim();
    return {
      ...enquiry,
      created_by_name: names.get(normalise(creator)) ??
        (isAccountIdentifier(creator) ? "Unknown user" : creator || "Unknown user"),
    };
  });
}

export function enquiryCreatorName(enquiry: Enquiry) {
  return enquiry.created_by_name ??
    (needsCreatorLookup(enquiry) ? "Unknown user" : enquiry.created_by.trim() || "Unknown user");
}
