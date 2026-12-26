import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function FilterRow({ primary = false, children }: { primary?: boolean; children: ReactNode }) {
  return (
    <div className={cn(
      "grid min-w-0 grid-cols-1 items-start gap-2 sm:grid-cols-2 [&>button]:min-h-9 [&>button]:w-full",
      primary ? "md:grid-flow-col md:auto-cols-fr md:grid-cols-none" : "lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none",
    )}>
      {children}
    </div>
  );
}
