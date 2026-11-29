import {
  ArrowRight,
  CalendarCheck,
  ChevronRight,
  Clock3,
  GraduationCap,
  MessageCircleQuestion,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { UserRole } from "@/core/userRoles/types";
import { getActor } from "@/lib/auth/server";
import HomeEnquiryActions from "./_components/home-enquiries";
import HomeDate from "./_components/home-date";

function OpenCountCard({
  count,
  href,
  icon: Icon,
  label,
}: {
  count: number | null;
  href: string;
  icon: LucideIcon;
  label: string;
}) {
  return (
    <Card>
      <Link
        href={href}
        className="group flex items-center gap-3 rounded-xl p-4 hover:bg-accent hover:text-white focus-visible:bg-accent focus-visible:text-white focus-visible:outline-2 focus-visible:outline-ring dark:hover:bg-[#2D6A4F] dark:focus-visible:bg-[#2D6A4F]"
      >
        <Icon
          className="size-5 shrink-0 text-muted-foreground group-hover:text-white group-focus-visible:text-white"
          aria-hidden="true"
        />
        <div className="flex-1">
          <span className="text-sm font-medium">{label}</span>
          <p className="text-xl font-semibold tabular-nums">
            {count === null ? "Unavailable" : count.toLocaleString("en-AU")}
          </p>
        </div>
        <ChevronRight
          className="size-4 shrink-0 text-muted-foreground group-hover:text-white group-focus-visible:text-white"
          aria-hidden="true"
        />
      </Link>
    </Card>
  );
}

type TutorHomeClass = {
  class_id: string;
  subject_name: string;
  grade: number;
  day_of_week: string;
  start_time: string;
  end_time: string;
};

function formatClassTime(time: string) {
  const [hourText, minute = "00"] = time.split(":");
  const hour = Number(hourText);
  const period = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 || 12;
  return `${displayHour}:${minute} ${period}`;
}

function TutorClassesCard({ classes }: { classes: TutorHomeClass[] }) {
  return (
    <section className="space-y-3" aria-labelledby="tutor-classes-heading">
      <h2 id="tutor-classes-heading" className="flex items-center gap-2 text-lg font-semibold">
        <GraduationCap className="size-5" aria-hidden="true" />
        My classes
      </h2>
      {classes.length ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {classes.map((classItem) => (
            <Card key={classItem.class_id}>
              <Link
                href={`/students/attendance/${classItem.class_id}`}
                className="group flex h-full items-center justify-between gap-3 rounded-xl p-4 hover:bg-accent hover:text-white focus-visible:bg-accent focus-visible:text-white focus-visible:outline-2 focus-visible:outline-ring dark:hover:bg-[#2D6A4F] dark:focus-visible:bg-[#2D6A4F]"
                aria-label={`Mark attendance for ${classItem.subject_name}, Grade ${classItem.grade}, ${classItem.day_of_week}`}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {classItem.subject_name} · Grade {classItem.grade}
                  </span>
                  <span className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground group-hover:text-white group-focus-visible:text-white">
                    <Clock3 className="size-3.5 shrink-0" aria-hidden="true" />
                    {classItem.day_of_week} · {formatClassTime(classItem.start_time)}–{formatClassTime(classItem.end_time)}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1 text-sm font-medium">
                  Mark attendance
                  <ArrowRight className="size-4" aria-hidden="true" />
                </span>
              </Link>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="p-4 text-sm text-muted-foreground">
          No classes are assigned to you.
        </Card>
      )}
    </section>
  );
}

export default async function Home() {
  const { role, supabase, user } = await getActor();
  const canViewCounts =
    role === UserRole.Admin || role === UserRole.Receptionist;
  const counts = canViewCounts
    ? await Promise.all([
        supabase
          .from("PaymentFollowUp")
          .select("follow_up_id", { count: "exact", head: true })
          .eq("is_completed", false),
        supabase
          .from("Enquiry")
          .select("enquiry_id", { count: "exact", head: true })
          .eq("is_closed", false),
      ])
    : null;
  const { data: terms, error: termScheduleError } = await supabase
    .from("Term")
    .select("name, year, start_date, end_date")
    .order("start_date", { ascending: true });
  let tutorClasses: TutorHomeClass[] = [];

  if (role === UserRole.Tutor && user?.id) {
    const { data: tutor } = await supabase
      .from("Tutor")
      .select("tutor_id")
      .eq("auth_user_id", user.id)
      .maybeSingle();

    if (tutor) {
      const { data: classRows } = await supabase
        .from("ClassTime")
        .select(
          "class_id, day_of_week, start_time, end_time, subject_offering:SubjectOffering(subject_name, grade)",
        )
        .eq("tutor_id", tutor.tutor_id);

      const dayOrder = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
      tutorClasses = (classRows ?? [])
        .map((classRow) => ({
          class_id: classRow.class_id,
          subject_name: classRow.subject_offering?.subject_name ?? "Class",
          grade: classRow.subject_offering?.grade ?? 0,
          day_of_week: classRow.day_of_week,
          start_time: classRow.start_time,
          end_time: classRow.end_time,
        }))
        .sort(
          (a, b) =>
            dayOrder.indexOf(a.day_of_week) - dayOrder.indexOf(b.day_of_week) ||
            a.start_time.localeCompare(b.start_time),
        );
    }
  }

  return (
    <main className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Home</h1>
        {canViewCounts && <HomeEnquiryActions />}
      </div>
      <HomeDate
        terms={terms ?? []}
        termScheduleAvailable={!termScheduleError}
      />
      {role === UserRole.Tutor && <TutorClassesCard classes={tutorClasses} />}
      {counts && (
        <div className="grid w-full gap-3 sm:grid-cols-2">
          <OpenCountCard
            count={counts[0].count}
            href="/students/follow-up"
            icon={CalendarCheck}
            label="Open follow-ups"
          />
          <OpenCountCard
            count={counts[1].count}
            href="/students/enquiries"
            icon={MessageCircleQuestion}
            label="Open enquiries"
          />
        </div>
      )}
    </main>
  );
}
