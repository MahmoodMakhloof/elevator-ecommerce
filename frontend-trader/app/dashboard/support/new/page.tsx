"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { Send } from "lucide-react";

import { PageHeader, Section } from "@/components/portal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ButtonLoading } from "@/components/ui/loading";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { apiClient } from "@/lib/api/client";
import { getErrorMessage } from "@/lib/api/errors";
import { interpolate, useI18n } from "@/lib/i18n";
import {
  MESSAGE_MAX_LENGTH,
  SUBJECT_MAX_LENGTH,
  SUPPORT_CATEGORIES,
  type SupportCategory,
} from "@/lib/support";

const SUBJECT_MIN_LENGTH = 5;
const MESSAGE_MIN_LENGTH = 10;

type Field = "title" | "category" | "message";

export default function NewTicketPage() {
  const router = useRouter();
  const { t } = useI18n();
  const ids = { title: useId(), category: useId(), message: useId() };
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<SupportCategory | "">("");
  const [message, setMessage] = useState("");
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [submitting, setSubmitting] = useState(false);

  const lengthError = (value: string, min: number, max: number) => {
    const v = value.trim();
    if (!v) return t.validation.required;
    if (v.length < min) return interpolate(t.validation.minLength, { min });
    if (v.length > max) return interpolate(t.validation.maxLength, { max });
    return null;
  };

  const errors: Record<Field, string | null> = {
    title: lengthError(title, SUBJECT_MIN_LENGTH, SUBJECT_MAX_LENGTH),
    category: category ? null : t.validation.required,
    message: lengthError(message, MESSAGE_MIN_LENGTH, MESSAGE_MAX_LENGTH),
  };
  const shown = (field: Field) => (touched[field] ? errors[field] : null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ title: true, category: true, message: true });
    if (errors.title || errors.category || errors.message || !category) return;
    setSubmitting(true);
    try {
      const ticket = await apiClient.createTicket({
        title: title.trim(),
        category,
        message: message.trim(),
      });
      toast.success(t.support.created);
      router.push(ticket?.id ? `/dashboard/support/${ticket.id}` : "/dashboard/support");
    } catch (err) {
      toast.error(getErrorMessage(err, t, t.support.createError));
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <PageHeader
        title={t.support.newTitle}
        description={t.support.newDescription}
        backHref="/dashboard/support"
        backLabel={t.support.backToTickets}
        className="mb-0 md:mb-0"
      />

      <Section>
        <form onSubmit={submit} noValidate className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <Label htmlFor={ids.title}>{t.support.subject}</Label>
            <Input
              id={ids.title}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => setTouched((s) => ({ ...s, title: true }))}
              placeholder={t.support.subjectPlaceholder}
              maxLength={SUBJECT_MAX_LENGTH}
              aria-invalid={Boolean(shown("title"))}
              aria-describedby={shown("title") ? `${ids.title}-error` : undefined}
              disabled={submitting}
            />
            <FieldError id={`${ids.title}-error`} message={shown("title")} />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor={ids.category}>{t.support.category}</Label>
            <Select
              value={category}
              onValueChange={(v) => {
                setCategory(v as SupportCategory);
                setTouched((s) => ({ ...s, category: true }));
              }}
              disabled={submitting}
            >
              <SelectTrigger
                id={ids.category}
                className="w-full"
                aria-invalid={Boolean(shown("category"))}
                aria-describedby={shown("category") ? `${ids.category}-error` : undefined}
                onBlur={() => setTouched((s) => ({ ...s, category: true }))}
              >
                <SelectValue placeholder={t.support.categoryPlaceholder} />
              </SelectTrigger>
              <SelectContent>
                {SUPPORT_CATEGORIES.map((code) => (
                  <SelectItem key={code} value={code}>
                    {t.support.categories[code]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError id={`${ids.category}-error`} message={shown("category")} />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor={ids.message}>{t.support.messageLabel}</Label>
            <Textarea
              id={ids.message}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onBlur={() => setTouched((s) => ({ ...s, message: true }))}
              placeholder={t.support.messagePlaceholder}
              rows={7}
              maxLength={MESSAGE_MAX_LENGTH}
              aria-invalid={Boolean(shown("message"))}
              aria-describedby={shown("message") ? `${ids.message}-error` : undefined}
              disabled={submitting}
            />
            <FieldError id={`${ids.message}-error`} message={shown("message")} />
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button asChild variant="outline">
              <Link href="/dashboard/support">{t.common.cancel}</Link>
            </Button>
            <Button type="submit" variant="electric" disabled={submitting}>
              {submitting ? <ButtonLoading /> : <Send className="rtl:-scale-x-100" aria-hidden="true" />}
              {submitting ? t.support.sending : t.support.submit}
            </Button>
          </div>
        </form>
      </Section>
    </div>
  );
}

function FieldError({ id, message }: { id: string; message: string | null }) {
  if (!message) return null;
  return (
    <p id={id} className="text-xs font-medium text-destructive">
      {message}
    </p>
  );
}
