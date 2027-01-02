

// TO BE SHARED
export type SmsTemplateCategory = "owing" | "general";
export type SmsSendMode = { mock: boolean; sender: string | null };

export interface GetSMSTemplateResponse {
  id: string;
  provider: string;
  name: string;
  content: string;
  variables: string[];
  category: SmsTemplateCategory;
}

export interface SMSTemplateSummary {
  id: string;
  provider: string;
  name: string;
  variables: string[];
  category: SmsTemplateCategory;
}

export interface UpdateSMSTemplateRequest {
  name: string;
  content: string;
  category: SmsTemplateCategory;
}

export type CreateSMSTemplateRequest = UpdateSMSTemplateRequest;

export type OwingSmsContext = { enrolmentId: string; termId: string };
export type StudentSmsContext = { studentId: string; termId: string };
export type OwingSmsSend = {
  enrolment_id: string;
  term_id: string;
  template_id: string;
  phone_number: string;
  sent_at: string;
};
export type StudentSmsSend = {
  student_id: string;
  term_id: string;
  template_id: string;
  phone_number: string;
  sent_at: string;
};
