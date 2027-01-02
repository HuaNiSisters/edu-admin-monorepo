import axios from "axios";

export class SmsConfigurationError extends Error {
  constructor(testCredentials = false) {
    super(testCredentials
      ? "Twilio test credentials cannot create SMS templates or send live SMS. Configure live credentials on the backend."
      : "Twilio is not configured correctly. Check the backend's account status and credentials.");
    this.name = "SmsConfigurationError";
  }
}

export async function smsRequest<T>(request: () => Promise<T>): Promise<T> {
  try {
    return await request();
  } catch (error: unknown) {
    if (axios.isAxiosError<{ code?: string; message?: string }>(error)) {
      const data = error.response?.data;
      // Also support backends deployed before the configuration error code was added.
      if (data?.code === "TWILIO_CONFIGURATION_ERROR" ||
          (error.response?.status === 503 && data?.message?.startsWith("Twilio authentication failed")) ||
          (error.response?.status === 503 && data?.message?.startsWith("Twilio test credentials"))) {
        throw new SmsConfigurationError(Boolean(data?.message?.startsWith("Twilio test credentials")));
      }
    }
    throw error;
  }
}
