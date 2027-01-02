"use client";

import { useState } from "react";
import { toast } from "sonner";

export function PdfDownloadLink({ generate, label, disabled = false }: {
  generate: () => Promise<{ bytes: Uint8Array; filename: string }>;
  label: string;
  disabled?: boolean;
}) {
  const [generating, setGenerating] = useState(false);
  return (
    <button
      type="button"
      className="text-sm font-medium text-primary underline underline-offset-4 disabled:opacity-50"
      disabled={disabled || generating}
      onClick={async () => {
        setGenerating(true);
        try {
          const { bytes, filename } = await generate();
          const url = URL.createObjectURL(new Blob([Uint8Array.from(bytes).buffer], { type: "application/pdf" }));
          const link = document.createElement("a");
          link.href = url;
          link.download = filename;
          document.body.append(link);
          link.click();
          link.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "Could not generate the PDF.");
        } finally {
          setGenerating(false);
        }
      }}
    >
      {generating ? "Generating PDF…" : label}
    </button>
  );
}
