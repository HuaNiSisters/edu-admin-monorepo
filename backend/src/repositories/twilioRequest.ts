// Provider errors can contain Authorization headers and credentials in URLs.
// Never pass the original error or its cause to the application logger.
export async function twilioRequest<T>(request: () => Promise<T>): Promise<T> {
  try {
    return await request();
  } catch (error: unknown) {
    const details = error as {
      status?: number;
      code?: number;
      response?: { status?: number; data?: { code?: number } };
    } | null;
    const status = details?.response?.status ?? details?.status;
    const code = details?.response?.data?.code ?? details?.code;
    if (code === 20008) {
      throw Object.assign(
        new Error("Twilio test credentials cannot access this resource. Configure live credentials for SMS templates."),
        { statusCode: 503, code: "TWILIO_CONFIGURATION_ERROR" },
      );
    }
    if (status === 401 || status === 403) {
      throw Object.assign(
        new Error("Twilio authentication failed. Check that the configured account is active and its credentials match."),
        { statusCode: 503, code: "TWILIO_CONFIGURATION_ERROR" },
      );
    }
    throw Object.assign(new Error("Twilio request failed."), { statusCode: 502 });
  }
}
