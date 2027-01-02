import {
  SmsSendMode,
  OwingSmsContext,
  OwingSmsSend,
  StudentSmsSend,
  StudentSmsContext,
  CreateSMSTemplateRequest,
  GetSMSTemplateResponse,
  SMSTemplateSummary,
  UpdateSMSTemplateRequest,
} from "../../types/sms";

interface ISMSRepo {
  getSmsSendMode: () => Promise<SmsSendMode>;
  getOwingSmsSendsAsync: () => Promise<OwingSmsSend[]>;
  getStudentSmsSendsAsync: (termId: string) => Promise<StudentSmsSend[]>;
  getSMSTemplatesAsync: () => Promise<SMSTemplateSummary[]>;
  createSMSTemplateAsync: (
    data: CreateSMSTemplateRequest,
  ) => Promise<GetSMSTemplateResponse>;
  getSMSTemplateByIdAsync: (id: string) => Promise<GetSMSTemplateResponse>;
  updateSMSTemplateAsync: (
    id: string,
    data: UpdateSMSTemplateRequest,
  ) => Promise<GetSMSTemplateResponse>;
  sendSMSTemplateAsync: (
    templateId: string,
    toPhoneNumber: string,
    templateVariables?: Record<string, string>,
    owing?: OwingSmsContext,
    student?: StudentSmsContext,
  ) => Promise<void>;
}

export type { ISMSRepo };
