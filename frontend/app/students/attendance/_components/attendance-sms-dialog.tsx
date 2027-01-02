"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { smsService } from "@/lib/services";
import type { SMSTemplateSummary, StudentSmsSend } from "@/lib/api/types/sms";
import { formatPhoneNumber, toSmsPhoneNumber } from "@/utils/phone-utils";
import { toast } from "sonner";
import { SmsConfigurationError } from "@/lib/utils/sms-errors";
import Link from "next/link";
import { PreviousSms } from "@/components/previous-sms";

export type AttendanceSmsStudent = {
  studentId: string;
  firstName: string;
  lastName: string;
  studentMobile: string;
  parents: { firstName: string; lastName: string; mobile: string }[];
};

type Props = {
  students: AttendanceSmsStudent[];
  selectedIds: Set<string>;
  templates: SMSTemplateSummary[];
  templatesLoading?: boolean;
  templatesError?: string;
  termId: string;
  previousSends: StudentSmsSend[];
  historyLoading?: boolean;
  historyError?: string;
  onSent: (sends: StudentSmsSend[]) => void;
};

export default function AttendanceSmsDialog({ students, selectedIds, templates, templatesLoading, templatesError, termId, previousSends, historyLoading, historyError, onSent }: Props) {
  const [open, setOpen] = useState(false);
  const [templateId, setTemplateId] = useState("");
  const [templateContent, setTemplateContent] = useState("");
  const [loadingTemplate, setLoadingTemplate] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [recipientIndex, setRecipientIndex] = useState(0);
  const selectedStudents = useMemo(() => students.filter((student) => selectedIds.has(student.studentId)), [students, selectedIds]);
  const history = previousSends
    .filter((send) => send.term_id === termId && selectedIds.has(send.student_id))
    .map((send) => {
      const student = selectedStudents.find((item) => item.studentId === send.student_id);
      return {
        key: JSON.stringify([send.student_id, send.term_id, send.template_id, send.phone_number]),
        studentName: student ? `${student.firstName} ${student.lastName}` : "Student",
        templateName: templates.find((template) => template.id === send.template_id)?.name ?? "SMS template",
        phone: send.phone_number,
        sentAt: send.sent_at,
      };
    });
  const previewStudent = selectedStudents[0];
  const parent = previewStudent?.parents[0];
  const values: Record<string, string> = {
    "student.full_name": previewStudent ? `${previewStudent.firstName} ${previewStudent.lastName}`.trim() : "",
    "student.first_name": previewStudent?.firstName ?? "",
    "student.last_name": previewStudent?.lastName ?? "",
    "student.mobile": previewStudent?.studentMobile ?? "",
    "parent1.full_name": parent ? `${parent.firstName} ${parent.lastName}`.trim() : "",
    "parent1.first_name": parent?.firstName ?? "",
    "parent1.last_name": parent?.lastName ?? "",
    "parent1.phone": parent?.mobile ?? "",
  };
  const usedVariables = [...new Set([...templateContent.matchAll(/{{(.*?)}}/g)].map((match) => match[1]?.trim()).filter((value): value is string => Boolean(value)))];
  const preview = templateContent.replace(/{{(.*?)}}/g, (match, variable: string) => values[variable.trim()] ?? match);
  const recipients = previewStudent ? [
    { label: `Student: ${previewStudent.firstName} ${previewStudent.lastName}`, phone: previewStudent.studentMobile },
    ...previewStudent.parents.map((item) => ({ label: `Parent: ${item.firstName} ${item.lastName}`, phone: item.mobile })),
  ].filter((recipient) => toSmsPhoneNumber(recipient.phone)) : [];

  useEffect(() => {
    if (!open || !templateId) return;
    let cancelled = false;
    setLoadingTemplate(true);
    setError("");
    smsService.getSMSTemplateByIdAsync(templateId).then((template) => {
      if (!cancelled) setTemplateContent(template.content);
    }).catch((error: unknown) => {
      if (!cancelled) setError(error instanceof SmsConfigurationError ? error.message : "Unable to load this SMS template.");
    }).finally(() => {
      if (!cancelled) setLoadingTemplate(false);
    });
    return () => { cancelled = true; };
  }, [open, templateId]);

  const send = async () => {
    const targets = selectedStudents.flatMap((student) => {
      const parents = student.parents.map((item) => item.mobile).filter(Boolean);
      const phones = parents.length ? parents : [student.studentMobile];
      return phones.map((phone) => ({ student, phone: toSmsPhoneNumber(phone) }));
    }).filter((target): target is { student: AttendanceSmsStudent; phone: string } => Boolean(target.phone));
    const failed = targets.filter(({ student }) => usedVariables.some((variable) => {
      const p = student.parents[0];
      const mapped: Record<string, string> = {
        "student.full_name": `${student.firstName} ${student.lastName}`.trim(),
        "student.first_name": student.firstName,
        "student.last_name": student.lastName,
        "student.mobile": student.studentMobile,
        "parent1.full_name": p ? `${p.firstName} ${p.lastName}`.trim() : "",
        "parent1.first_name": p?.firstName ?? "",
        "parent1.last_name": p?.lastName ?? "",
        "parent1.phone": p?.mobile ?? "",
      };
      return !mapped[variable]?.trim();
    }));
    if (!templateId || !templateContent.trim() || failed.length) {
      setError(failed.length ? "Some selected students are missing details required by this template." : "Select a template with message content.");
      return;
    }
    setSending(true);
    setError("");
    const sent: StudentSmsSend[] = [];
    let configurationError = "";
    for (const { student, phone } of targets) {
      if (configurationError) break;
      const p = student.parents[0];
      const mapped: Record<string, string> = {
        "student.full_name": `${student.firstName} ${student.lastName}`.trim(),
        "student.first_name": student.firstName,
        "student.last_name": student.lastName,
        "student.mobile": student.studentMobile,
        "parent1.full_name": p ? `${p.firstName} ${p.lastName}`.trim() : "",
        "parent1.first_name": p?.firstName ?? "",
        "parent1.last_name": p?.lastName ?? "",
        "parent1.phone": p?.mobile ?? "",
      };
      try {
        await smsService.sendSMSTemplateAsync(templateId, phone, Object.fromEntries(usedVariables.map((variable) => [variable, mapped[variable]])), undefined, { studentId: student.studentId, termId });
        sent.push({ student_id: student.studentId, term_id: termId, template_id: templateId, phone_number: phone, sent_at: new Date().toISOString() });
      } catch (error: unknown) {
        if (error instanceof SmsConfigurationError) configurationError = error.message;
      }
    }
    setSending(false);
    if (sent.length) {
      onSent(sent);
      toast.success(`Sent ${sent.length} message${sent.length === 1 ? "" : "s"}.`);
      if (configurationError) toast.error(configurationError);
      setOpen(false);
    } else setError("No messages were sent. Check recipient numbers and template details.");
    if (configurationError) setError(configurationError);
  };

  return <>
    <Button disabled={!selectedStudents.length} onClick={() => setOpen(true)}>Send message</Button>
    <Dialog open={open} onOpenChange={(next) => { if (!sending) setOpen(next); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Select SMS Template</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <Select disabled={sending || templatesLoading || Boolean(templatesError) || !templates.length} value={templateId} onValueChange={(id) => { setTemplateId(id); setTemplateContent(""); setRecipientIndex(0); setError(""); }}>
            <SelectTrigger className="w-full"><SelectValue placeholder={templatesLoading ? "Loading templates…" : !templates.length ? "No SMS templates available" : "Select a template"} /></SelectTrigger>
            <SelectContent>{templates.map((template) => <SelectItem key={template.id} value={template.id}>{template.name}</SelectItem>)}</SelectContent>
          </Select>
          {templatesError ? <p role="alert" className="text-sm text-destructive">{templatesError}</p> : !templatesLoading && !templates.length && <div className="space-y-2 text-sm text-muted-foreground">
            <p>Class messages require a General SMS template. Owing templates are reserved for payment reminders.</p>
            <Link href="/admin/sms-templates" className="font-medium text-primary underline underline-offset-4">Manage SMS templates</Link>
          </div>}
          {templateId && <>
            <h3 className="text-sm font-medium">Preview</h3>
            {recipients.length > 1 && <Select value={String(recipientIndex)} onValueChange={(value) => setRecipientIndex(Number(value))}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Preview recipient" /></SelectTrigger>
              <SelectContent>{recipients.map((recipient, index) => <SelectItem key={index} value={String(index)}>{recipient.label} ({formatPhoneNumber(recipient.phone) || "No mobile"})</SelectItem>)}</SelectContent>
            </Select>}
            <div className="min-h-20 whitespace-pre-wrap rounded-md border bg-muted/40 p-3 text-sm">{loadingTemplate ? "Loading preview…" : preview || "This template is empty."}</div>
            <p className="text-xs text-muted-foreground">Preview uses {previewStudent ? `${previewStudent.firstName} ${previewStudent.lastName}` : "the selected student"}’s details. Sending goes to each student’s parent when available, otherwise the student.</p>
            {usedVariables.length > 0 && <div className="space-y-1 text-xs"><h4 className="font-medium">Tag values</h4>{usedVariables.map((variable) => <div key={variable} className="flex justify-between gap-3 border-b py-1 last:border-0"><code>{variable}</code><span>{values[variable] || "No value"}</span></div>)}</div>}
          </>}
          {historyLoading ? <p className="text-xs text-muted-foreground">Loading previous SMS…</p>
            : historyError ? <p className="text-xs text-destructive">{historyError}</p>
            : <PreviousSms entries={history} />}
          <p className="text-sm text-muted-foreground">Send to {selectedStudents.length} selected student{selectedStudents.length === 1 ? "" : "s"}.</p>
          {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={sending} onClick={() => setOpen(false)}>Close</Button>
          <Button disabled={sending || loadingTemplate || Boolean(templatesError) || !templates.some((item) => item.id === templateId) || !templateContent.trim() || !targetsValid(selectedStudents)} onClick={() => void send()}>{sending && <Loader2 className="mr-2 size-4 animate-spin" />}{sending ? "Sending…" : "Send"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}

function targetsValid(students: AttendanceSmsStudent[]) {
  return students.length > 0 && students.every((student) => toSmsPhoneNumber(student.parents[0]?.mobile || student.studentMobile));
}
