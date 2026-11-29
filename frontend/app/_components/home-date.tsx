"use client";

import { useEffect, useState } from "react";
import { CalendarDays, GraduationCap } from "lucide-react";
import { Card } from "@/components/ui/card";

type HomeTerm = {
  name: number;
  year: number;
  start_date: string;
  end_date: string;
};

function getLocalDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dateKeyToUtcDay(dateKey: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

export default function HomeDate({
  terms,
  termScheduleAvailable = true,
}: {
  terms: HomeTerm[];
  termScheduleAvailable?: boolean;
}) {
  const [today, setToday] = useState<Date | null>(null);

  useEffect(() => {
    const updateToday = () => setToday(new Date());
    updateToday();
    const interval = window.setInterval(updateToday, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  const dateKey = today ? getLocalDateKey(today) : null;
  const currentTerm = dateKey
    ? terms.find(
        (term) =>
          term.start_date.slice(0, 10) <= dateKey &&
          dateKey <= term.end_date.slice(0, 10),
      )
    : null;
  const weekNumber =
    currentTerm && dateKey
      ? Math.floor(
          (dateKeyToUtcDay(dateKey) -
            dateKeyToUtcDay(currentTerm.start_date.slice(0, 10))) /
            (7 * 24 * 60 * 60 * 1000),
        ) + 1
      : null;

  return (
    <Card className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <CalendarDays className="size-5" aria-hidden="true" />
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Today</p>
          <p className="text-xl font-semibold" aria-live="polite">
            {today
              ? new Intl.DateTimeFormat("en-AU", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                }).format(today)
              : "Loading date…"}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-5 border-t pt-4 sm:min-w-[320px] sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
        <div>
          <p className="text-sm text-muted-foreground">Week</p>
          <p className="flex items-center gap-2 font-medium">
            <CalendarDays className="size-4 text-muted-foreground" aria-hidden="true" />
            {weekNumber
              ? `Week ${weekNumber}`
              : !today
                ? "—"
                : termScheduleAvailable
                  ? "Term break"
                  : "Unavailable"}
          </p>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Term</p>
          <p className="flex items-center gap-2 font-medium">
            <GraduationCap className="size-4 text-muted-foreground" aria-hidden="true" />
            {currentTerm
              ? `Term ${currentTerm.name} ${currentTerm.year}`
              : !today
                ? "—"
                : termScheduleAvailable
                  ? "No active term"
                  : "Unavailable"}
          </p>
        </div>
      </div>
    </Card>
  );
}
