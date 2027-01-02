"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAsync } from "@/hooks/use-async";
import { smsService } from "@/lib/services";
import { actionToSampleContext, SMSAction } from "@/types/smsActions";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { SmsConfigurationError } from "@/lib/utils/sms-errors";
import SmsConfigurationAlert from "./sms-configuration-alert";
import SmsTemplateVariableSelector, {
  cloneTemplateContext,
  getContextValue,
  getInvalidTemplateVariables,
  getTemplateVariables,
  type SmsTemplateContext,
} from "./sms-template-variable-selector";
import type { SmsTemplateCategory } from "@/lib/api/types/sms";
import { hasTenPhoneDigits, toSmsPhoneNumber } from "@/utils/phone-utils";
import { PhoneNumberInput } from "@/components/ui/phone-number-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const SMSTemplateData = ({
  templateId,
  smsAction,
  isEditing,
  onSaved,
}: {
  templateId: string;
  smsAction: SMSAction;
  isEditing?: boolean;
  onSaved?: () => void;
}) => {
  const { run } = useAsync();

  const [sampleContext, setSampleContext] = useState<SmsTemplateContext>(() =>
    cloneTemplateContext(actionToSampleContext[smsAction]),
  );
  const [content, setContent] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [templateName, setTemplateName] = useState("");
  const [category, setCategory] = useState<SmsTemplateCategory>("owing");
  const [toTestPhoneNumber, setToTestPhoneNumber] = useState("");
  const [testPhoneTouched, setTestPhoneTouched] = useState(false);
  const testPhoneError = testPhoneTouched && hasTenPhoneDigits(toTestPhoneNumber) && !toSmsPhoneNumber(toTestPhoneNumber)
    ? "Enter a valid Australian mobile number." : undefined;
  const [configurationError, setConfigurationError] = useState("");
  const [loaded, setLoaded] = useState(false);

  const templateVariables = useMemo(
    () => getTemplateVariables(content),
    [content],
  );
  const invalidVariables = useMemo(
    () => getInvalidTemplateVariables(content, sampleContext),
    [content, sampleContext],
  );
  const validationError =
    invalidVariables.length > 0
      ? `The following variables are not valid: ${invalidVariables.join(", ")}`
      : "";

  useEffect(() => {
    let cancelled = false;
    setLoaded(false);
    setConfigurationError("");
    smsService.getSMSTemplateByIdAsync(templateId).then((template) => {
      if (cancelled) return;
      setTemplateName(template.name);
      setContent(template.content);
      setCategory(template.category);
      setLoaded(true);
    }).catch((error: unknown) => {
      if (cancelled) return;
      if (error instanceof SmsConfigurationError) setConfigurationError(error.message);
      else toast.error("Unable to load this SMS template.");
    });
    return () => { cancelled = true; };
  }, [smsAction, templateId]);

  function runSmsAction(action: () => Promise<void>) {
    run(async () => {
      setConfigurationError("");
      try {
        await action();
      } catch (error) {
        if (error instanceof SmsConfigurationError) setConfigurationError(error.message);
        else throw error;
      }
    });
  }

  useEffect(() => {
    const action = category === "general" ? SMSAction.General : SMSAction.Owings;
    setSampleContext(cloneTemplateContext(actionToSampleContext[action]));
  }, [category]);

  function saveTemplate() {
    runSmsAction(async () => {
      if (!templateName.trim()) {
        throw new Error("Please provide a template name before saving.");
      }
      if (validationError) {
        throw new Error("Please fix template errors before saving.");
      }

      await smsService.updateSMSTemplateAsync(templateId, {
        name: templateName.trim(),
        content,
        category,
      });
      toast.success("Template updated successfully!", {
        position: "top-center",
      });
      onSaved?.();
    });
  }

  function sendTestSMS() {
    setTestPhoneTouched(true);
    const phoneNumber = toSmsPhoneNumber(toTestPhoneNumber);
    if (!hasTenPhoneDigits(toTestPhoneNumber) || !phoneNumber) {
      toast.error("Enter a valid Australian mobile number.");
      return;
    }

    const sampleVariables = Object.fromEntries(
      templateVariables.map((variable) => [
        variable,
        String(getContextValue(sampleContext, variable) ?? ""),
      ]),
    );

    runSmsAction(async () => {
      await smsService.sendSMSTemplateAsync(
        templateId,
        phoneNumber,
        sampleVariables,
      );
      toast.success("Test SMS sent successfully!", {
        position: "top-center",
      });
    });
  }

  return (
    <>
    <div className="mb-4"><SmsConfigurationAlert message={configurationError} /></div>
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="min-w-0 space-y-6">
        <div className="space-y-2">
          <label htmlFor="sms-template-name" className="text-sm font-medium">
            Template name
          </label>
          <Input
            id="sms-template-name"
            placeholder="Template name"
            value={templateName}
            onChange={(event) => setTemplateName(event.target.value)}
            disabled={!isEditing}
          />
        </div>
        <div className="space-y-2">
          <label htmlFor="sms-template-category" className="text-sm font-medium">
            Template group
          </label>
          <Select
            value={category}
            onValueChange={(value) => setCategory(value as SmsTemplateCategory)}
            disabled={!isEditing}
          >
            <SelectTrigger id="sms-template-category">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="owing">Owing</SelectItem>
              <SelectItem value="general">General</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-sm text-muted-foreground">
            General templates are available for class and attendance messages. Owing templates are available for payment reminders.
          </p>
        </div>
        <SmsTemplateVariableSelector
          textareaRef={textareaRef}
          content={content}
          context={sampleContext}
          editable={Boolean(isEditing)}
          onContentChange={setContent}
        />
      </div>

      <div className="min-w-0 space-y-4 lg:sticky lg:top-6">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor="sms-template-message"
              className="text-sm font-medium"
            >
              Message
            </label>
            <span className="text-sm text-muted-foreground">
              {content.length}/1600
            </span>
          </div>
          <Textarea
            id="sms-template-message"
            ref={textareaRef}
            value={content}
            placeholder="Template content e.g. Hi {{student.full_name}}"
            onChange={(event) => setContent(event.target.value)}
            disabled={!isEditing}
            maxLength={1600}
            className="min-h-[360px] resize-y text-base leading-relaxed lg:min-h-[480px]"
          />
          {validationError && (
            <p className="text-destructive text-sm" role="alert">
              {validationError}
            </p>
          )}
        </div>
        {isEditing ? (
          <div className="flex justify-end">
            <Button
              onClick={saveTemplate}
              disabled={!loaded || !templateName.trim() || Boolean(validationError)}
            >
              Save template
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-end gap-3 rounded-md border p-4">
            <div className="min-w-0 flex-1 space-y-2">
              <label
                htmlFor="test-phone-number"
                className="text-sm font-medium"
              >
                Send test SMS to
              </label>
              <PhoneNumberInput
                id="test-phone-number"
                required
                placeholder="Enter phone number"
                value={toTestPhoneNumber}
                onBlur={() => setTestPhoneTouched(true)}
                onValueChange={setToTestPhoneNumber}
                error={testPhoneError}
              />
            </div>
            <Button onClick={sendTestSMS} disabled={!loaded || !toTestPhoneNumber.trim()}>
              Send Test SMS
            </Button>
          </div>
        )}
      </div>
    </div>
    </>
  );
};

export default SMSTemplateData;
