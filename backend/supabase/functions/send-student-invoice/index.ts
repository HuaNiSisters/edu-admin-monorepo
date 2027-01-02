import { createClient } from "npm:@supabase/supabase-js@2";
import { isInvoiceEmailSummary, renderInvoiceEmail, type InvoiceEmailSummary } from "./invoice-email-template.ts";
import { buildInvoiceEmailSummary, type InvoiceEnrolment } from "./invoice-email-summary.ts";
import { peakInvoiceLogoBase64 } from "./peak-invoice-logo.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store, private",
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...cors, "Content-Type": "application/json" },
  });
}

function base64Utf8(value: string) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(binary);
}

function invoiceSubject(name: string, term: { year: number; name: number }, kind: "invoice" | "receipt") {
  return `Student ${kind} ${term.year} Term ${term.name} - ${name}`;
}

function invoiceMessage(
  sender: string, emails: string[], name: string,
  term: { year: number; name: number }, filename: string, pdf: string, summary: InvoiceEmailSummary,
  kind: "invoice" | "receipt",
) {
  const boundary = `invoice_${crypto.randomUUID()}`;
  const related = `related_${crypto.randomUUID()}`;
  const alternative = `alternative_${crypto.randomUUID()}`;
  const subject = `=?UTF-8?B?${base64Utf8(invoiceSubject(name, term, kind))}?=`;
  const message = kind === "receipt"
    ? `Hi ${name},\n\nThanks for paying! Here is your receipt for ${term.year} Term ${term.name}.\n\nPlease keep this receipt as proof of payment for the term.\n\nThank you,\nPEAK Tuition`
    : `Hello ${name},\n\nPlease find your invoice attached for ${term.year} Term ${term.name}.\n\nThank you,\nPEAK Tuition`;
  const wrap = (value: string) => value.match(/.{1,76}/g) ?? [];
  const content = summary ? [
    `--${boundary}`, `Content-Type: multipart/related; boundary="${related}"`, "",
    `--${related}`, `Content-Type: multipart/alternative; boundary="${alternative}"`, "",
    `--${alternative}`, "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64", "", ...wrap(base64Utf8(message)), "",
    `--${alternative}`, "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64", "", ...wrap(base64Utf8(renderInvoiceEmail(name, term, summary, kind))), "",
    `--${alternative}--`, `--${related}`,
    'Content-Type: image/png; name="peak-tuition-logo.png"',
    'Content-Disposition: inline; filename="peak-tuition-logo.png"',
    "Content-ID: <peak-invoice-logo>", "Content-Transfer-Encoding: base64", "",
    ...wrap(peakInvoiceLogoBase64), "", `--${related}--`,
  ] : [
    `--${boundary}`, "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64", "", ...wrap(base64Utf8(message)),
  ];
  const lines = [
    `From: ${sender}`, `To: ${emails.join(", ")}`, `Subject: ${subject}`,
    "MIME-Version: 1.0", `Content-Type: multipart/mixed; boundary="${boundary}"`, "",
    ...content, "",
    `--${boundary}`, `Content-Type: application/pdf; name="${filename}"`,
    `Content-Disposition: attachment; filename="${filename}"`,
    "Content-Transfer-Encoding: base64", "", ...(pdf.match(/.{1,76}/g) ?? []),
    `--${boundary}--`, "",
  ];
  return base64Utf8(lines.join("\r\n")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return reply({ error: "Method not allowed." }, 405);

  const authorization = request.headers.get("Authorization");
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!authorization) return reply({ error: "Please sign in." }, 401);
  if (!url || !anonKey || !serviceKey) return reply({ error: "Email service is not configured." }, 503);

  const auth = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user }, error: authError } = await auth.auth.getUser();
  if (authError || !user) return reply({ error: "Please sign in." }, 401);
  if (!["admin", "reception"].includes(user.app_metadata?.role)) {
    return reply({ error: "Only admin and reception staff can email invoices." }, 403);
  }

  const body = await request.json().catch(() => null);
  const db = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  if (body?.action === "owing-history") {
    if (!Array.isArray(body.owings) || !body.owings.length || body.owings.length > 100 ||
        !body.owings.every((owing: { studentId?: unknown; termId?: unknown } | null) =>
          owing && typeof owing.studentId === "string" && uuid.test(owing.studentId) &&
          typeof owing.termId === "string" && uuid.test(owing.termId))) {
      return reply({ error: "Invalid owing history request." }, 400);
    }
    const keys = new Set<string>(body.owings.map((owing: { studentId: string; termId: string }) =>
      JSON.stringify([owing.studentId, owing.termId])));
    const studentIds = [...new Set<string>(body.owings.map((owing: { studentId: string }) => owing.studentId))];
    const termIds = [...new Set<string>(body.owings.map((owing: { termId: string }) => owing.termId))];
    const latest = new Map<string, { studentId: string; termId: string; sentAt: string }>();
    for (let offset = 0; latest.size < keys.size; offset += 1000) {
      const { data: sends, error } = await db.from("InvoiceEmailSend")
        .select("student_id,term_id,sent_at")
        .in("student_id", studentIds).in("term_id", termIds)
        .eq("kind", "invoice").eq("status", "sent")
        .order("sent_at", { ascending: false }).order("request_id", { ascending: false })
        .range(offset, offset + 999);
      if (error) return reply({ error: "Could not load invoice send history." }, 503);
      for (const send of sends ?? []) {
        const key = JSON.stringify([send.student_id, send.term_id]);
        if (keys.has(key) && !latest.has(key) && send.sent_at) {
          latest.set(key, { studentId: send.student_id, termId: send.term_id, sentAt: send.sent_at });
        }
      }
      if (!sends || sends.length < 1000) break;
    }
    return reply({ sends: [...latest.values()] });
  }
  const kind = body?.kind ?? "invoice";
  const termScope = typeof body?.termId === "string";
  if (!body || !["details", "send"].includes(body.action) ||
      !["invoice", "receipt"].includes(kind) ||
      (termScope && (kind !== "invoice" || !uuid.test(body.termId))) ||
      typeof body.studentId !== "string" || !uuid.test(body.studentId) ||
      !Array.isArray(body.paymentIds) || (!termScope && body.paymentIds.length < 1) ||
      (termScope && body.paymentIds.length !== 0) ||
      body.paymentIds.length > 200 ||
      !body.paymentIds.every((id: unknown) => Number.isSafeInteger(id) && Number(id) > 0) ||
      new Set(body.paymentIds).size !== body.paymentIds.length) {
    return reply({ error: "Invalid invoice request." }, 400);
  }
  const paymentIds: number[] = [...body.paymentIds].sort((a, b) => a - b);
  const { data: student, error: studentError } = await db.from("Student")
    .select("first_name,last_name,email").eq("student_id", body.studentId).maybeSingle();
  if (studentError) return reply({ error: "Could not load student." }, 503);
  if (!student) return reply({ error: "Student not found." }, 404);

  const paymentFields = "payment_id,enrolment_id,receipt,payment_date,payment_type,follow_up_date,is_trial_follow_up,notes,amount_paid,credit_count,cash_discount_cents";
  let payments: any[] = [];
  let termId: string;
  if (termScope) {
    termId = body.termId;
    const { data: rows, error } = await db.from("Enrolment").select("enrolment_id")
      .eq("student_id", body.studentId).eq("term_id", termId).eq("status", "active");
    if (error) return reply({ error: "Could not load enrolments." }, 503);
    if (!rows?.length) return reply({ error: "No active enrolments for this term." }, 404);
    const result = await db.from("Payment").select(paymentFields).in("enrolment_id", rows.map(r => r.enrolment_id));
    if (result.error) return reply({ error: "Could not load payments." }, 503);
    payments = result.data ?? [];
  } else {
    const result = await db.from("Payment").select(paymentFields).in("payment_id", paymentIds);
    if (result.error) return reply({ error: "Could not load payments." }, 503);
    payments = result.data ?? [];
    if (payments.length !== paymentIds.length) return reply({ error: "Payment not found." }, 404);
    const { data: enrolments, error } = await db.from("Enrolment")
      .select("enrolment_id,student_id,term_id").in("enrolment_id", payments.map(p => p.enrolment_id));
    if (error) return reply({ error: "Could not verify payments." }, 503);
    if (!enrolments?.length || enrolments.some(e => e.student_id !== body.studentId) ||
        new Set(enrolments.map(e => e.term_id)).size !== 1 ||
        new Set(enrolments.map(e => e.enrolment_id)).size !== new Set(payments.map(p => p.enrolment_id)).size) {
      return reply({ error: "Payments do not belong to this student and term." }, 400);
    }
    termId = enrolments[0].term_id;
  }
  const groupKeys = payments.map(p => p.receipt?.trim()
    ? JSON.stringify([p.receipt.trim(), p.payment_date, p.payment_type, p.follow_up_date, p.is_trial_follow_up, p.notes])
    : `payment:${p.payment_id}`);
  if (!termScope && new Set(groupKeys).size !== 1) return reply({ error: "Payments do not form one document." }, 400);
  if (kind === "receipt" && !payments.some(p => Number(p.amount_paid) > 0)) {
    return reply({ error: "A receipt requires a recorded payment." }, 400);
  }

  const { data: links, error: linksError } = await db.from("StudentParent")
    .select("student_parent_id,parent_id").eq("student_id", body.studentId)
    .order("student_parent_id", { ascending: true });
  if (linksError) return reply({ error: "Could not load parents." }, 503);
  const parentIds = (links ?? []).slice(0, 2).map(p => p.parent_id);
  const { data: parents, error: parentsError } = parentIds.length
    ? await db.from("Parent").select("parent_id,email").in("parent_id", parentIds)
    : { data: [], error: null };
  if (parentsError) return reply({ error: "Could not load parent emails." }, 503);

  const recipients = [
    { label: "Student", email: student.email?.trim() ?? "" },
    ...[0, 1].map(index => ({
      label: `Parent ${index + 1}`,
      email: parents?.find(p => p.parent_id === parentIds[index])?.email?.trim() ?? "",
    })),
  ];
  const sender = Deno.env.get("INVOICE_EMAIL_FROM")?.trim() ?? "";
  const clientId = Deno.env.get("GMAIL_CLIENT_ID");
  const clientSecret = Deno.env.get("GMAIL_CLIENT_SECRET");
  const refreshToken = Deno.env.get("GMAIL_REFRESH_TOKEN");
  const configured = Boolean(sender && emailPattern.test(sender) && clientId && clientSecret && refreshToken);

  const { data: term, error: termError } = await db.from("Term")
    .select("year,name,start_date,end_date").eq("term_id", termId).single();
  if (termError || !term) return reply({ error: "Could not load the invoice term." }, 503);
  const { data: termEnrolments, error: summaryError } = await db.from("Enrolment")
    .select("enrolment_id,class_id,status,ClassTime(day_of_week,start_time,end_time,SubjectOffering(subject_name,grade,location,price_per_term))")
    .eq("student_id", body.studentId).eq("term_id", termId);
  if (summaryError || !termEnrolments) return reply({ error: "Could not load invoice details." }, 503);
  const receiptCutoff = kind === "receipt" ? [...payments].sort((a, b) =>
    String(b.payment_date ?? "").localeCompare(String(a.payment_date ?? "")) || b.payment_id - a.payment_id
  )[0] : null;
  let summaryPayments = payments;
  if (receiptCutoff) {
    const ids = [...new Set([
      ...termEnrolments.filter(e => e.status === "active").map(e => e.enrolment_id),
      ...payments.map(p => p.enrolment_id),
    ])];
    const result = await db.from("Payment").select(paymentFields).in("enrolment_id", ids);
    if (result.error) return reply({ error: "Could not load the receipt balance." }, 503);
    summaryPayments = (result.data ?? []).filter((p: any) => {
      const date = String(p.payment_date ?? "");
      const cutoffDate = String(receiptCutoff.payment_date ?? "");
      return date < cutoffDate || (date === cutoffDate && p.payment_id <= receiptCutoff.payment_id);
    });
  }
  let summary: InvoiceEmailSummary;
  try {
    summary = buildInvoiceEmailSummary(term, summaryPayments, termEnrolments as unknown as InvoiceEnrolment[], termScope || kind === "receipt");
    if (receiptCutoff?.payment_date) {
      summary.invoiceDate = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "Australia/Sydney" }).format(new Date(receiptCutoff.payment_date));
    }
    if (kind === "receipt") {
      const baseYear = term.name <= 3 ? term.year - 1 : term.year;
      const { data: schedule, error } = await db.from("Term").select("name,year,start_date,end_date")
        .in("year", [baseYear, baseYear + 1]);
      if (error) return reply({ error: "Could not load term dates." }, 503);
      const short = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", timeZone: "Australia/Sydney" });
      summary.termSchedule = (schedule ?? []).filter(t =>
        (t.year === baseYear && t.name >= 4) || (t.year === baseYear + 1 && t.name <= 3)
      ).sort((a, b) => String(a.start_date).localeCompare(String(b.start_date))).map(t => ({
        label: `Term ${t.name} (${t.year})`,
        dates: `${short.format(new Date(t.start_date))} - ${short.format(new Date(t.end_date))}`,
        weeks: t.name === 5 ? 8 : 10,
      }));
    }
    if (!isInvoiceEmailSummary(summary)) throw new Error("Invalid summary");
  } catch {
    return reply({ error: "Could not prepare invoice details." }, 503);
  }
  const studentName = `${student.first_name} ${student.last_name}`.trim();
  if (body.action === "details") {
    let historyQuery = db.from("InvoiceEmailSend")
      .select("request_id,recipients,sender,status,sent_at,created_at")
      .eq("student_id", body.studentId).eq("kind", kind);
    historyQuery = termScope ? historyQuery.eq("term_id", termId) : historyQuery.overlaps("payment_ids", paymentIds);
    const { data: history, error } = await historyQuery.order("created_at", { ascending: false });
    if (error) return reply({ error: "Could not load invoice email history. Check the database migration." }, 503);
    const html = renderInvoiceEmail(studentName, term, summary, kind)
      .replace("cid:peak-invoice-logo", `data:image/png;base64,${peakInvoiceLogoBase64}`);
    return reply({
      recipients, sender, configured, history,
      preview: { subject: invoiceSubject(studentName, term, kind), html },
    });
  }

  if (!configured) return reply({ error: "Gmail invoice delivery is not configured." }, 503);
  if (typeof body.requestId !== "string" || !uuid.test(body.requestId) ||
      !Array.isArray(body.emails) || !body.emails.length || body.emails.length > 3 ||
      !body.emails.every((email: unknown) => typeof email === "string" && emailPattern.test(email)) ||
      typeof body.pdfBase64 !== "string" || body.pdfBase64.length > 8_000_000 ||
      !body.pdfBase64.startsWith("JVBERi0") || !/^[A-Za-z0-9+/]+={0,2}$/.test(body.pdfBase64) ||
      typeof body.filename !== "string" || !(kind === "receipt" ? /^Receipt-[a-z0-9-]+\.pdf$/i : /^Invoice-[a-z0-9-]+\.pdf$/i).test(body.filename)) {
    return reply({ error: "Invalid email or PDF attachment." }, 400);
  }
  const keys = [...new Set<string>(body.emails.map((e: string) => e.toLowerCase()))].sort();
  const allowed = new Map(recipients.filter(r => r.email).map(r => [r.email.toLowerCase(), r.email]));
  if (keys.some(email => !allowed.has(email))) {
    return reply({ error: "Recipient details changed. Reopen the invoice dialog." }, 409);
  }
  const emails = keys.map(key => allowed.get(key)!);

  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "refresh_token", client_id: clientId!, client_secret: clientSecret!,
      refresh_token: refreshToken!,
    }),
  }).catch(() => null);
  const token = await tokenResponse?.json().catch(() => null);
  if (!tokenResponse?.ok || !token?.access_token) {
    return reply({ error: "Gmail authorization has expired or failed. Reconnect the sending account." }, 503);
  }

  // Gmail has no send idempotency key. Only the request that inserts the row may send.
  const { error: insertError } = await db.from("InvoiceEmailSend").insert({
    request_id: body.requestId, student_id: body.studentId, payment_ids: paymentIds,
    term_id: termId, kind, recipients: emails, sender, status: "pending", created_by: user.id,
  });
  if (insertError && insertError.code !== "23505") {
    return reply({ error: "Could not record the email request. No email was sent." }, 503);
  }
  const { data: attempt, error: attemptError } = await db.from("InvoiceEmailSend")
    .select("*").eq("request_id", body.requestId).single();
  if (attemptError || !attempt || attempt.student_id !== body.studentId ||
      attempt.term_id !== termId || attempt.kind !== kind ||
      attempt.created_by !== user.id || JSON.stringify(attempt.payment_ids) !== JSON.stringify(paymentIds) ||
      JSON.stringify(attempt.recipients) !== JSON.stringify(emails) || attempt.sender !== sender) {
    return reply({ error: "Email request does not match the original." }, 409);
  }
  if (attempt.status === "sent") return reply({ sentAt: attempt.sent_at });
  if (insertError) {
    return reply({ error: "This send is unconfirmed. Check Gmail Sent before sending again." }, 409);
  }

  let delivery: Response;
  try {
    delivery = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token.access_token}`, "Content-Type": "application/json",
      },
      body: JSON.stringify({
        raw: invoiceMessage(
          sender, emails, studentName,
          term, body.filename, body.pdfBase64, summary, kind,
        ),
      }),
    });
  } catch {
    return reply({ error: "Delivery could not be confirmed. Check Gmail Sent before sending again." }, 502);
  }
  const result = await delivery.json().catch(() => null);
  if (!delivery.ok || !result?.id) {
    if ([400, 401, 403, 429].includes(delivery.status)) {
      await db.from("InvoiceEmailSend").delete().eq("request_id", body.requestId);
      return reply({ error: `Gmail rejected the send (HTTP ${delivery.status}). Check Gmail authorization and sending limits.` }, 502);
    }
    return reply({ error: "Gmail did not confirm delivery. Check Gmail Sent before sending again." }, 502);
  }
  const sentAt = new Date().toISOString();
  const { error: updateError } = await db.from("InvoiceEmailSend")
    .update({ status: "sent", sent_at: sentAt, provider_id: result.id })
    .eq("request_id", body.requestId);
  if (updateError) {
    return reply({ error: "Gmail accepted the email, but history could not be saved. Check Gmail Sent before sending again." }, 503);
  }
  return reply({ sentAt });
});
