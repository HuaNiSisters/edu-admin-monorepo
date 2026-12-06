import type { SmsReminderType } from "../../generated/prisma/enums.js";

export type ReminderType = SmsReminderType;
export type SmsTemplateCategory = "owing" | "general";

// MAKE THIS SHARED
export interface GetSMSTemplateResponse {
  id: string;
  provider: string;
  name: string;
  content: string;
  variables: string[];
  category: SmsTemplateCategory;
}

export interface SmsTemplateContentRequest {
  name: string;
  content: string;
}

export interface UpdateSMSTemplateRequest extends SmsTemplateContentRequest {
  category: SmsTemplateCategory;
}

export interface SMSTemplateSummary {
  id: string;
  provider: string;
  name: string;
  variables: string[];
  category: SmsTemplateCategory;
}

export interface CreateSMSTemplateRequest {
  category: SmsTemplateCategory;
  name: string;
  content: string;
}

export type SmsTemplateVariableMapping = Record<string, string>;

export interface ProviderSMSTemplate {
  providerTemplateId: string;
  name: string;
  content: string;
  variableMapping: SmsTemplateVariableMapping;
}

export interface ISmsProvider {
  readonly provider: string;
  getSMSTemplateById(
    providerTemplateId: string,
    variableMapping: SmsTemplateVariableMapping,
  ): Promise<ProviderSMSTemplate>;
  createSMSTemplate(
    requestParams: SmsTemplateContentRequest,
  ): Promise<ProviderSMSTemplate>;
  updateSMSTemplate(
    providerTemplateId: string,
    requestParams: SmsTemplateContentRequest,
  ): Promise<ProviderSMSTemplate>;
  deleteSMSTemplate(providerTemplateId: string): Promise<void>;
  sendSMSTemplate(
    providerTemplateId: string,
    toPhoneNumber: string,
    variables: Record<string, string>,
    variableMapping: SmsTemplateVariableMapping,
  ): Promise<string>;
}
