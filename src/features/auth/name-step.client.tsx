"use client";

import { ArrowLeft, User } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition, type FormEvent } from "react";
import { ContactSettingCard } from "@/components/domain/contact-setting-card";
import { Alert } from "@/components/patterns/alert";
import { FormField } from "@/components/patterns/form-field";
import { Button } from "@/components/ui/button";
import { Heading } from "@/components/ui/heading";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Link } from "@/components/ui/link";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/cn";
import { failureText, fieldErrorText, type Translator } from "@/i18n/failure-text";
import type { ActionResult } from "@/types/action";
import { saveProfileName } from "./actions";
import { NAME_MAX_LENGTH, NAME_MIN_LENGTH } from "./constants";

/**
 * Why the visitor is being asked: right after a first sign-in ("signup"), or because they tried to
 * post a property or contact an owner without a name. Only "signup" is reached today; the other two
 * are designed states that the posting and enquiry features will use (ADD-04).
 */
export type NameReason = "signup" | "post" | "enquire";

/**
 * Saves the customer's "Let builders and agents contact me" (ADR-226): the buyer-interest action, handed down by the
 * sign-in page only while `FLAG_BUYER_INTEREST` is on. The database writes the audit entry.
 */
export type SaveBuilderContact = (input: { on: boolean }) => Promise<ActionResult<{ on: boolean }>>;

type NameStepProps = {
  reason: NameReason;
  /**
   * When given (the flag is on), a new account's name step also shows the Settings tab's switch, OFF until the customer
   * turns it on (WEB-BL-014). Its position is saved on Save and on Skip; left off, nothing is sent.
   */
  saveBuilderContact?: SaveBuilderContact;
  /** Called once the name is saved, or skipped: the page decides what comes next. */
  onDone: () => void;
};

/**
 * The name step (ADD-04): one field, saved on the visitor's own profile. The quick check here only
 * saves a round trip; the server checks the name again and decides whose profile it is from the
 * session. A name is never needed to browse, so after a sign-in the visitor may skip it and will be
 * asked again before posting or enquiring. Words come from en.json.
 *
 * With the contact switch on, Save saves the name first and then the switch, so a failed switch never loses the name:
 * the step then stays, shows the generic error, and Save or Skip tries the switch again (turning it off lets the
 * customer go on). Skip saves only the switch.
 */
export function NameStep({ reason, onDone, saveBuilderContact }: NameStepProps) {
  const translate = useTranslations("auth.name");
  // The same cast the helper's own test uses: next-intl's strict translator type is wider than Translator.
  const translateAll = useTranslations() as unknown as Translator;
  const translateContact = useTranslations("buyerInterest.settings");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();
  const busy = pending || saved;
  const asked = reason === "signup";
  const contactShown = asked && saveBuilderContact !== undefined;
  const [contactOn, setContactOn] = useState(false);

  /** Saves the switch when the customer turned it on; says whether the step may move on. */
  async function saveContact(): Promise<boolean> {
    if (!asked || saveBuilderContact === undefined || !contactOn) return true;
    try {
      const result = await saveBuilderContact({ on: true });
      if (result.ok) return true;
      setFailure(failureText(translateAll, result));
    } catch {
      setFailure(translateAll("errors.INTERNAL"));
    }
    return false;
  }

  function finish() {
    // Stay in the busy state until the page has moved on.
    setSaved(true);
    onDone();
  }

  function skip() {
    if (busy) return;
    if (!contactShown || !contactOn) {
      onDone();
      return;
    }
    setFailure(null);
    startTransition(async () => {
      if (await saveContact()) finish();
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (name.trim().replace(/\s+/g, " ").length < NAME_MIN_LENGTH) {
      setError(translateAll("validation.nameTooShort"));
      return;
    }
    setError(null);
    setFailure(null);
    startTransition(async () => {
      const result = await saveProfileName({ name });
      if (result.ok) {
        if (await saveContact()) finish();
        return;
      }
      const fieldError = result.fieldErrors?.name?.[0];
      if (fieldError) setError(fieldErrorText(translateAll, fieldError));
      else setFailure(failureText(translateAll, result));
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <span
        className={cn(
          "grid size-12 place-items-center rounded-pill",
          asked ? "bg-success-tint text-success" : "bg-info-tint text-info",
        )}
      >
        <Icon icon={User} />
      </span>
      <div>
        <Heading as="h1" size="2">
          {translate(
            reason === "post" ? "postTitle" : reason === "enquire" ? "enquireTitle" : "title",
          )}
        </Heading>
        <Text variant="lead" className="mt-2">
          {translate(
            reason === "post" ? "postLead" : reason === "enquire" ? "enquireLead" : "lead",
          )}
        </Text>
      </div>

      {failure ? <Alert tone="danger">{failure}</Alert> : null}

      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        <FormField
          label={translate("label")}
          required
          hint={translate("counter", { count: name.length, max: NAME_MAX_LENGTH })}
          {...(error ? { error } : {})}
        >
          <Input
            name="name"
            autoComplete="name"
            placeholder={translate("placeholder")}
            maxLength={NAME_MAX_LENGTH}
            invalid={error !== null}
            disabled={busy}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (error) setError(null);
            }}
          />
        </FormField>
        {contactShown ? (
          <ContactSettingCard
            label={translateContact("contactLabel")}
            hint={translateContact("contactHint")}
            checked={contactOn}
            pending={busy}
            onCheckedChange={setContactOn}
          />
        ) : null}
        <Button
          type="submit"
          variant="accent"
          size="lg"
          className="w-full"
          loading={busy}
          disabled={busy}
        >
          {busy ? translate("saving") : translate("save")}
        </Button>
      </form>

      {asked ? (
        <div className="flex flex-col items-center gap-1 text-center">
          <Button variant="ghost" onClick={skip} disabled={busy}>
            {translate("skip")}
          </Button>
          <Text variant="caption" tone="muted">
            {translate("askAgain")}
          </Text>
        </div>
      ) : (
        <p className="text-center">
          <Link href="/" className="inline-flex items-center gap-2">
            <Icon icon={ArrowLeft} size="sm" />
            {translate("back")}
          </Link>
        </p>
      )}
    </div>
  );
}
