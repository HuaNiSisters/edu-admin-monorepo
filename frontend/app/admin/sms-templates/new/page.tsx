"use client";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAsync } from "@/hooks/use-async";
import { smsService } from "@/lib/services";
import { actionToSampleContext, SMSAction } from "@/types/smsActions";
import { ArrowLeft, Loader2 } from "lucide-react";
import type { FormEvent } from "react";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { SmsConfigurationError } from "@/lib/utils/sms-errors";
import SmsConfigurationAlert from "../_components/sms-configuration-alert";
import SmsTemplateVariableSelector, {
  cloneTemplateContext,
  getInvalidTemplateVariables,
} from "../_components/sms-template-variable-selector";
import type { SmsTemplateCategory } from "@/lib/api/types/sms";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function CreateSMSTemplatePage() {
  const router = useRouter();
  const { run, isPending } = useAsync();
  const [templateName, setTemplateName] = useState("");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState<SmsTemplateCategory>("general");
  const [configurationError, setConfigurationError] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const sampleContext = useMemo(
    () => cloneTemplateContext(actionToSampleContext[category === "general" ? SMSAction.General : SMSAction.Owings]),
    [category],
  );
  const invalidVariables = useMemo(
    () => getInvalidTemplateVariables(content, sampleContext),
    [content, sampleContext],
  );

  const canSubmit =
    templateName.trim().length > 0 &&
    content.trim().length > 0 &&
    invalidVariables.length === 0 &&
    !isPending;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;

    run(async () => {
      setConfigurationError("");
      let template;
      try {
        template = await smsService.createSMSTemplateAsync({
          name: templateName.trim(),
          content: content.trim(),
          category,
        });
      } catch (error) {
        if (error instanceof SmsConfigurationError) {
          setConfigurationError(error.message);
          return;
        }
        throw error;
      }
      toast.success("SMS template created successfully", {
        position: "top-center",
      });
      sessionStorage.setItem("selectedSmsTemplateId", template.id);
      router.push("/admin/sms-templates");
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Back to SMS templates"
          onClick={() => router.push("/admin/sms-templates")}
        >
          <ArrowLeft className="size-4" />
        </Button>
        <div>
          <h1 className="text-2xl font-semibold">Create SMS template</h1>
        </div>
      </div>

      <SmsConfigurationAlert message={configurationError} />

      <Card>
        <CardHeader></CardHeader>
        <CardContent>
          <form className="space-y-6" onSubmit={handleSubmit}>
            <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
              <div className="min-w-0 space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="template-name">Template name</Label>
                  <Input
                    id="template-name"
                    value={templateName}
                    onChange={(event) => setTemplateName(event.target.value)}
                    placeholder="Outstanding payment reminder"
                    autoComplete="off"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="template-category">Template group</Label>
                  <Select
                    value={category}
                    onValueChange={(value) => setCategory(value as SmsTemplateCategory)}
                  >
                    <SelectTrigger id="template-category">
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
                  editable
                  onContentChange={setContent}
                />
              </div>
              <div className="min-w-0 lg:sticky lg:top-6">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="template-content">Message</Label>
                    <span className="text-muted-foreground text-sm">
                      {content.length}/1600
                    </span>
                  </div>
                  <Textarea
                    ref={textareaRef}
                    id="template-content"
                    value={content}
                    onChange={(event) => setContent(event.target.value)}
                    placeholder={
                      category === "owing"
                        ? "Hi {{student.full_name}}, your balance is {{invoice.amount_due}}."
                        : "Hi {{student.full_name}}, ..."
                    }
                    maxLength={1600}
                    className="min-h-[360px] resize-y text-base leading-relaxed lg:min-h-[480px]"
                  />
                  {invalidVariables.length > 0 && (
                    <p className="text-destructive text-sm" role="alert">
                      The following variables are not valid:{" "}
                      {invalidVariables.join(", ")}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() => router.push("/admin/sms-templates")}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={!canSubmit}>
                {isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
                Create template
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
