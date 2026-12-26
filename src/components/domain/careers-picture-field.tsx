/**
 * CareersPictureField: the banner picture box of the admin's Careers page content, with its picture, its buttons and its
 * description.
 * Purpose: lets the super admin upload, replace or remove the picture of the Careers banner and say what it shows
 *   (WEB-BL-022, ADR-273). Owner: design system. It uploads nothing itself: the page passes `onFile` and says what came of
 *   it through `state` and `error`. With no picture the box says the teal arch panel is shown.
 * Props: src (the picture's address, or empty), alt and onAltChange (the description for screen readers), altError (a
 *   sentence under the description), state ("idle" | "uploading"), error (a sentence under the picture, or nothing),
 *   words ({ title, hint, choose, replace, remove, uploading, none, previewAlt, altLabel, altHint }, already translated),
 *   altMax, accept, onFile, onRemove, disabled, inputRef (so the page can open the file picker again, for "Choose another"
 *   after a picture was too heavy), className.
 * Responsive: the picture sits above its buttons and the description on a phone; from 768 px it sits beside them. The
 *   picture keeps its shape and is never stretched.
 * Accessibility: the file picker is a real input reached by its button; the buttons name what they do; the error is an
 *   alert with an icon, never colour alone; while uploading the box is marked busy and nothing can be pressed; the
 *   description box is labelled and needed whenever there is a picture.
 * States: no picture, a picture, uploading, an error, a problem with the description, disabled.
 * Dependencies: Button, Icon, Input, FormField, cn. Tests: site-careers-parts.test.tsx; Design Lab "Careers" (WEB-BL-022).
 * UX reference: none drawn; follows the Builder logo box and the admin sponsors' picture slot.
 */
import { CircleX, Upload } from "lucide-react";
import { useId, useRef, type RefObject } from "react";
import { FormField } from "@/components/patterns/form-field";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";

type CareersPictureFieldWords = {
  title: string;
  hint: string;
  choose: string;
  replace: string;
  remove: string;
  uploading: string;
  /** Shown instead of the picture when there is none. */
  none: string;
  /** The picture's description for the preview when none is typed yet. */
  previewAlt: string;
  altLabel: string;
  altHint: string;
};

type CareersPictureFieldProps = {
  src: string;
  alt: string;
  onAltChange: (alt: string) => void;
  altError?: string | undefined;
  altMax: number;
  state?: "idle" | "uploading";
  error?: string | undefined;
  words: CareersPictureFieldWords;
  accept?: string;
  onFile: (file: File) => void;
  onRemove: () => void;
  disabled?: boolean;
  inputRef?: RefObject<HTMLInputElement | null>;
  className?: string;
};

function CareersPictureField({
  src,
  alt,
  onAltChange,
  altError,
  altMax,
  state = "idle",
  error,
  words,
  accept = "image/jpeg,image/png,image/webp",
  onFile,
  onRemove,
  disabled = false,
  inputRef,
  className,
}: CareersPictureFieldProps) {
  const inputId = useId();
  const ownInput = useRef<HTMLInputElement>(null);
  const input = inputRef ?? ownInput;
  const busy = state === "uploading";
  const locked = disabled || busy;

  return (
    <div
      data-slot="careers-picture-field"
      aria-busy={busy || undefined}
      className={cn("flex min-w-0 flex-col gap-3", className)}
    >
      <div className="flex flex-col gap-1">
        <label htmlFor={inputId} className="font-bold text-ink">
          {words.title}
        </label>
        <p className="text-small text-muted">{words.hint}</p>
      </div>
      <div className="flex min-w-0 flex-col gap-4 md:flex-row md:items-start">
        <span
          className={cn(
            "grid aspect-16/10 w-full max-w-72 shrink-0 place-items-center overflow-hidden rounded-lg border bg-canvas-sunken",
            error ? "border-danger" : "border-line",
          )}
        >
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element -- a picture of any shape from the site's own storage, shown for the admin to check
            <img
              src={src}
              alt={alt.trim() || words.previewAlt}
              className="size-full object-cover"
            />
          ) : (
            <span className="px-3 text-center text-small text-muted">{words.none}</span>
          )}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={locked}
              loading={busy}
              iconStart={<Icon icon={Upload} size="sm" />}
              onClick={() => input.current?.click()}
            >
              {busy ? words.uploading : src ? words.replace : words.choose}
            </Button>
            {src && !busy ? (
              <Button type="button" variant="ghost" size="sm" disabled={locked} onClick={onRemove}>
                {words.remove}
              </Button>
            ) : null}
          </div>
          <FormField
            label={words.altLabel}
            hint={words.altHint}
            required={src !== ""}
            {...(altError ? { error: altError } : {})}
          >
            <Input
              value={alt}
              disabled={disabled}
              maxLength={altMax}
              autoComplete="off"
              onChange={(event) => onAltChange(event.target.value)}
            />
          </FormField>
        </div>
        <input
          ref={input}
          id={inputId}
          type="file"
          accept={accept}
          disabled={locked}
          className="sr-only"
          tabIndex={-1}
          onChange={(event) => {
            const chosen = event.target.files?.[0];
            if (chosen) onFile(chosen);
            event.target.value = "";
          }}
        />
      </div>
      {error ? (
        <p role="alert" className="flex items-start gap-2 text-small text-danger-text">
          <Icon icon={CircleX} size="sm" className="mt-1 shrink-0" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}

export { CareersPictureField };
export type { CareersPictureFieldProps, CareersPictureFieldWords };
