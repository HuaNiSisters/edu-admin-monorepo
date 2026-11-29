"use server";

import { revalidatePath } from "next/cache";
import { UserRole } from "@/core/userRoles/types";
import { getActor } from "@/lib/auth/server";

export async function updateFollowUpStatus(
  followUpIds: number[],
  operation: "close" | "reopen",
): Promise<string | null> {
  const { role, supabase } = await getActor();
  if (role !== UserRole.Admin && role !== UserRole.Receptionist) {
    return "You do not have permission to update follow-ups.";
  }

  if (operation !== "close" && operation !== "reopen") return "Invalid follow-up action.";

  if (!Array.isArray(followUpIds) || followUpIds.length === 0 ||
      followUpIds.some((id) => !Number.isSafeInteger(id) || id < 1 || id > 2147483647)) {
    return "Select valid follow-ups.";
  }

  const { error } = operation === "reopen"
    ? await supabase.rpc("reopen_payment_follow_ups", { follow_up_ids: followUpIds })
    : await supabase
        .from("PaymentFollowUp")
        .update({ is_completed: true })
        .in("follow_up_id", followUpIds)
        .eq("is_completed", false);

  if (operation === "reopen" && error?.code === "23505") {
    return "A payment can have one open follow-up. Close any open follow-up for that payment and select only one follow-up per payment to reopen.";
  }
  if (operation === "reopen" && (error?.code === "PGRST202" || error?.code === "42883")) {
    return "Reopening is unavailable. Ask an administrator to verify the follow-up database migration.";
  }
  if (error?.code === "42501") {
    return "You do not have permission to update follow-ups.";
  }
  if (error) {
    console.error("Follow-up status update failed", { operation, code: error.code });
    return `Unable to ${operation} the selected follow-ups. Please try again.`;
  }

  revalidatePath("/students/follow-up");
  revalidatePath("/");
  return null;
}
