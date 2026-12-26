"use client";

import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ImageReduceFlow } from "@/components/domain/image-reduce-flow";
import { ProjectSaveBar } from "@/components/domain/project-save-bar";
import { SiteCareersFields } from "@/components/domain/site-careers-fields";
import { SiteCareersPreview } from "@/components/domain/site-careers-preview";
import { SiteContentLayout } from "@/components/domain/site-content-layout";
import { Alert } from "@/components/patterns/alert";
import { publicEnv } from "@/lib/public-env";
import { publicStorageUrl } from "@/lib/storage-url";
import { useImageReduce } from "@/lib/use-image-reduce";
import {
  careersPayloadOf,
  careersPicturePathFor,
  careersPicturePathOf,
  careersPreviewOf,
  careersProblemsOf,
  emphasisMissing,
  isCareersPictureType,
  type CareersFormValues,
  type CareersLimits,
} from "./careers-form";
import { createCareersStorage, type CareersStorage } from "./careers-storage";
import { CAREERS_PICTURE_BUCKET, CAREERS_PICTURE_MAX_BYTES } from "./constants";
import type { Problems } from "./form";
import {
  useSaveFlow,
  useScrollToProblems,
  useSiteContentFrame,
  type SaveContent,
} from "./save-flow.client";

export type CareersFormProps = {
  /** Where the boxes start: what is saved, or the starting words when nothing is saved. */
  initial: CareersFormValues;
  /** False while nothing is saved: the page then says the boxes hold the words visitors see today. */
  saved: boolean;
  /** The longest each box may be: the public side's own limits. */
  limits: CareersLimits;
  /** The save action. */
  save: SaveContent;
  /** Where the picture is sent; the real bucket unless a test gives its own. */
  storage?: CareersStorage;
  /** Where the Careers admin page is, for the way back. */
  backHref: string;
};

const NO_PROBLEMS: Problems = {};

/**
 * The admin's Careers page content (WEB-BL-022, ADR-273): every sentence and the picture of the public `/careers` page,
 * beside a small picture of the page. It works like the Hero page: it keeps what is typed, sends it to the save action,
 * and shows the server's problems on their boxes. Discard puts the boxes back to what was loaded.
 *
 * The picture is sent to the bucket as soon as it is chosen (a small picture is quick, and the preview then shows it as
 * visitors will see it). A picture that is over 480 KB is not refused: the person may lower its quality to fit (its hidden
 * data is taken out first). A picture sent in this visit and then replaced, removed, discarded or left unsaved is taken
 * away again; after a save, the picture the page used before (if it changed) is taken away too, because nothing points to
 * it any more. The save action decides again on the address.
 */
export function CareersForm({ initial, saved, limits, save, storage, backHref }: CareersFormProps) {
  const translate = useTranslations("admin.siteContent.careers");
  const common = useTranslations("admin.siteContent");
  const frame = useSiteContentFrame("careers_page");
  const [values, setValues] = useState<CareersFormValues>(initial);
  const [problems, setProblems] = useState<Problems>(NO_PROBLEMS);
  const bucket = useMemo(() => storage ?? createCareersStorage(), [storage]);
  const [uploading, setUploading] = useState(false);
  const [pictureError, setPictureError] = useState<string | undefined>(undefined);
  /** Pictures sent in this visit and not saved yet: taken away again when replaced, removed or discarded. */
  const unsaved = useRef(new Set<string>());
  const pictureInput = useRef<HTMLInputElement>(null);
  const reducer = useImageReduce({ limitBytes: CAREERS_PICTURE_MAX_BYTES });
  const alertAt = useScrollToProblems(problems);

  /** Takes a file of this visit away; a saved file is never touched here. */
  const dropIfUnsaved = (address: string) => {
    const path = careersPicturePathOf(address);
    if (path !== null && unsaved.current.has(path)) {
      unsaved.current.delete(path);
      void bucket.remove([path]);
    }
  };

  // A picture sent in this visit and never saved is taken away when the person leaves the page.
  useEffect(() => {
    const waiting = unsaved.current;
    return () => {
      if (waiting.size > 0) void bucket.remove([...waiting]);
    };
  }, [bucket]);

  /**
   * The save action, with the clean-up that must happen only when it worked: the picture the page used before is taken
   * away when a different one is saved, and the pictures of this visit are now saved ones.
   */
  const saveAndTidy: SaveContent = async (payload) => {
    const result = await save(payload);
    if (result.ok) {
      const before = careersPicturePathOf(initial.imageUrl);
      const now = careersPicturePathOf(values.imageUrl);
      unsaved.current.clear();
      if (before !== null && before !== now) void bucket.remove([before]);
    }
    return result;
  };
  const flow = useSaveFlow(saveAndTidy, {
    title: translate("saved.title"),
    text: translate("saved.text"),
  });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (flow.saving || uploading) return;
    setProblems(await flow.submit(careersPayloadOf(values)));
  };

  const upload = async (file: File) => {
    setUploading(true);
    try {
      const path = careersPicturePathFor(file, globalThis.crypto.randomUUID());
      if (!(await bucket.upload(path, file))) {
        setPictureError(translate("picture.failed"));
        return;
      }
      dropIfUnsaved(values.imageUrl);
      unsaved.current.add(path);
      const address = publicStorageUrl(
        publicEnv.NEXT_PUBLIC_SUPABASE_URL,
        CAREERS_PICTURE_BUCKET,
        path,
      );
      setValues((current) => ({ ...current, imageUrl: address }));
    } finally {
      setUploading(false);
    }
  };

  const choose = async (file: File) => {
    setPictureError(undefined);
    if (!isCareersPictureType(file.type)) {
      setPictureError(translate("picture.wrongType"));
      return;
    }
    const refused = await reducer.choose(file, (ready) => void upload(ready));
    if (refused !== null) setPictureError(translate("picture.wrongType"));
  };

  const removePicture = () => {
    setPictureError(undefined);
    dropIfUnsaved(values.imageUrl);
    setValues({ ...values, imageUrl: "", imageAlt: "" });
  };

  const discard = () => {
    if (unsaved.current.size > 0) void bucket.remove([...unsaved.current]);
    unsaved.current.clear();
    reducer.dismiss();
    setValues(initial);
    setProblems(NO_PROBLEMS);
    setPictureError(undefined);
  };

  const count = Object.keys(problems).length;
  const preview = careersPreviewOf(values, translate("preview.noHeadline"));

  return (
    <form onSubmit={submit} noValidate>
      <SiteContentLayout
        title={translate("title")}
        description={translate("description")}
        back={{ href: backHref, label: translate("back") }}
        previewLabel={frame.previewLabel}
        preview={<SiteCareersPreview {...preview} />}
        top={
          <>
            {count > 0 ? (
              <div ref={alertAt} tabIndex={-1}>
                <Alert tone="danger" title={common("problems.title", { count })}>
                  {common("problems.text")}
                </Alert>
              </div>
            ) : null}
            {saved ? null : (
              <Alert tone="info" title={translate("notSaved.title")}>
                {translate("notSaved.text")}
              </Alert>
            )}
          </>
        }
        footer={
          <ProjectSaveBar
            note={frame.saveNote}
            words={frame.saveWords}
            saving={flow.saving}
            onCancel={discard}
          />
        }
      >
        <SiteCareersFields
          values={values}
          errors={careersProblemsOf(problems, values)}
          onChange={setValues}
          limits={limits}
          disabled={flow.saving}
          emphasisMissing={emphasisMissing(values.headline, values.emphasis)}
          picture={{
            state: uploading ? "uploading" : "idle",
            error: pictureError,
            onFile: (file) => void choose(file),
            onRemove: removePicture,
            inputRef: pictureInput,
          }}
          pictureNote={
            <ImageReduceFlow
              prompt={reducer.prompt}
              onReduce={() => void reducer.reduce()}
              onUse={reducer.use}
              onChooseAnother={() => {
                reducer.dismiss();
                pictureInput.current?.click();
              }}
            />
          }
        />
      </SiteContentLayout>
    </form>
  );
}
