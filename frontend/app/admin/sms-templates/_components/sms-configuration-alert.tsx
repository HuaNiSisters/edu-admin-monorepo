export default function SmsConfigurationAlert({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
      <p className="font-medium">SMS service configuration error</p>
      <p className="mt-1">{message}</p>
    </div>
  );
}
