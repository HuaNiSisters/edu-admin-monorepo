import { Enquiry } from "@/lib/api/types/enquiry";
import { formatPhoneNumber } from "@/utils/phone-utils";
import { enquiryCreatorName } from "@/lib/utils/enquiry-creators";

function formatTimestamp(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString("en-AU", {
        timeZone: "Australia/Sydney",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
}

export function EnquiryExpandedDetails({ enquiry }: { enquiry: Enquiry }) {
  const details: [string, string | null | undefined][] = [
    ["School", enquiry.school],
    ["Gender", enquiry.gender],
    ["Home suburb", enquiry.suburb_of_home],
    ["Student mobile", formatPhoneNumber(enquiry.student_phone_number)],
    ["Email", enquiry.email_address],
    ["Preferred days / times", enquiry.preferred_class_days_times],
    ["Hear about us", enquiry.hear_about_us],
    ["Reference", enquiry.reference],
    ["Created at", formatTimestamp(enquiry.created_at)],
    ["Created by", enquiryCreatorName(enquiry)],
  ];

  return (
    <div id={`enquiry-details-${enquiry.enquiry_id}`} className="space-y-3 p-3">
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
        {details.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="font-medium text-muted-foreground">{label}</dt>
            <dd className="break-words">{value?.trim() || "—"}</dd>
          </div>
        ))}
      </dl>
      <dl className="text-sm">
        <dt className="font-medium text-muted-foreground">Additional comments</dt>
        <dd className="whitespace-pre-wrap break-words">
          {enquiry.additional_comments?.trim() ? enquiry.additional_comments : "—"}
        </dd>
      </dl>
    </div>
  );
}
