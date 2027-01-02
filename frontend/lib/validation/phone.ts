import { z } from "zod";
import { hasTenPhoneDigits, PHONE_DIGITS_ERROR } from "@/utils/phone-utils";

export const requiredPhoneSchema = (requiredMessage = "Phone number is required.") =>
  z.string().trim().min(1, requiredMessage).refine(hasTenPhoneDigits, PHONE_DIGITS_ERROR);

export const optionalPhoneSchema = z.string().trim()
  .refine(value => !value || hasTenPhoneDigits(value), PHONE_DIGITS_ERROR);

export function getPhoneFieldError(value: string, required: boolean): string | undefined {
  const result = (required ? requiredPhoneSchema() : optionalPhoneSchema).safeParse(value);
  return result.success ? undefined : result.error.issues[0]?.message;
}
