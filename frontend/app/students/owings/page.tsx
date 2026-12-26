"use client";

import { useCallback, useEffect, useState } from "react";
import { LoadingBar } from "@/components/loading-bar";
import { useAsync } from "@/hooks/use-async";
import { StudentOwing } from "@/lib/api/types/owing";
import { Term } from "@/lib/api/types";
import { paymentService, termService } from "@/lib/services";
import OwingsList from "./_components/owings-list";

export default function OwingsPage() {
  const [owings, setOwings] = useState<StudentOwing[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const { run, isPending } = useAsync();

  const fetchOwings = useCallback(() => {
    run(async () => {
      const [owingData, termData] = await Promise.all([
        paymentService.getStudentOwingsAsync(),
        termService.getTermsAsync(),
      ]);
      setOwings(owingData);
      setTerms(termData);
    });
  }, [run]);

  useEffect(() => {
    fetchOwings();
  }, [fetchOwings]);

  return (
    <div className="space-y-4">
      <LoadingBar isLoading={isPending} />
      <div>
        <h1 className="text-2xl font-semibold">Owings</h1>
      </div>
      <OwingsList owings={owings} terms={terms} />
    </div>
  );
}
