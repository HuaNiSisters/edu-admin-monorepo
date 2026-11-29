import { CalendarCheck, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { UserRole } from "@/core/userRoles/types";
import { getActor } from "@/lib/auth/server";
import HomeEnquiries from "./_components/home-enquiries";

export default async function Home() {
  const { role, supabase } = await getActor();
  const canViewFollowUps = role === UserRole.Admin || role === UserRole.Receptionist;
  const openFollowUpCount = canViewFollowUps
    ? (await supabase
        .from("PaymentFollowUp")
        .select("follow_up_id", { count: "exact", head: true })
        .eq("is_completed", false)).count
    : null;

  return (
    <main className="min-w-0 space-y-4">
      {canViewFollowUps && (
        <Card className="w-full sm:max-w-xs">
          <Link
            href="/students/follow-up"
            className="flex items-center gap-3 rounded-xl p-4 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
          >
            <CalendarCheck className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <div className="flex-1">
              <span className="text-sm font-medium">Open follow-ups</span>
              <p className="text-xl font-semibold tabular-nums">
                {openFollowUpCount === null ? "Unavailable" : openFollowUpCount.toLocaleString("en-AU")}
              </p>
            </div>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </Link>
        </Card>
      )}
      <HomeEnquiries />
    </main>
  );
}
