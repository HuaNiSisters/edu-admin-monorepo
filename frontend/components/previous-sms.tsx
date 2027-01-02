type PreviousSmsEntry = {
  key: string;
  studentName: string;
  templateName: string;
  phone: string;
  sentAt: string;
};

const sentDate = new Intl.DateTimeFormat("en-AU", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Australia/Sydney",
});

export function PreviousSms({ entries }: { entries: PreviousSmsEntry[] }) {
  const sorted = [...entries].sort((a, b) => Date.parse(b.sentAt) - Date.parse(a.sentAt));
  return (
    <details className="space-y-1 text-sm">
      <summary className="cursor-pointer font-medium">Previous SMS ({sorted.length})</summary>
      {sorted.length === 0 && <p className="text-xs text-muted-foreground">No previous SMS recorded.</p>}
      {sorted.map((entry) => (
        <p key={entry.key} className="break-words text-xs text-muted-foreground">
          {entry.studentName} · {entry.templateName} · {entry.phone} · Sent {sentDate.format(new Date(entry.sentAt))}
        </p>
      ))}
    </details>
  );
}
