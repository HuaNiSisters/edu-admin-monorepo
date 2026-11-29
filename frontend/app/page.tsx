import {
  CalendarCheck,
  ChevronRight,
  MessageCircleQuestion,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { UserRole } from "@/core/userRoles/types";
import { getActor } from "@/lib/auth/server";
import HomeEnquiryActions from "./_components/home-enquiries";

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

export default async function Home() {
  const { role, supabase } = await getActor();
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

  return (
    <main className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Home</h1>
        {canViewCounts && <HomeEnquiryActions />}
      </div>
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
