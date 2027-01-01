import { Button } from "@/components/ui/button";

export function SelectionSummary({ count, onClear }: { count: number; onClear: () => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-muted-foreground" aria-live="polite">{count} selected</span>
      {count > 0 && (
        <Button type="button" variant="outline" size="sm" onClick={onClear}>
          Clear selection
        </Button>
      )}
    </div>
  );
}
