"use client";

import { Heart } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useSyncExternalStore } from "react";
import { SaveButton } from "@/components/domain/property-card-controls.client";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { notify } from "@/lib/notify";
import {
  ensureSavedLoaded,
  getSavedSnapshot,
  projectKey,
  reloadSaved,
  subscribeSaved,
  toggleSaved,
} from "./saved-state";

/** Where a signed-out visitor is sent to save: sign-in, asked to come back to this page. */
function signInHref(): string {
  const back = `${window.location.pathname}${window.location.search}`;
  return `/auth?gate=save&redirect=${encodeURIComponent(back)}`;
}

/**
 * The saved state of one home, and a tap that changes it and tells the visitor what happened. A project uses the
 * same words (ADR-227: for a customer a project is a home); its key is `projectKey(slug)`.
 */
function useSavedHome(key: string) {
  const translate = useTranslations("saved");
  const snapshot = useSyncExternalStore(subscribeSaved, getSavedSnapshot, getSavedSnapshot);

  useEffect(() => {
    void ensureSavedLoaded(translate("saved"));
  }, [translate]);

  async function onToggle() {
    const outcome = await toggleSaved(key, signInHref());
    if (outcome === "saved") notify.success(translate("saved"));
    if (outcome === "removed") notify.success(translate("removed"));
    if (outcome === "failed") notify.error(translate("failed"));
  }

  return { saved: snapshot.saved.has(key), onToggle };
}

/** The heart on a home card (results, homepage, saved homes). */
export function SaveHomeButton({ shortId, className }: { shortId: string; className?: string }) {
  const { saved, onToggle } = useSavedHome(shortId);
  return (
    <SaveButton
      saved={saved}
      onToggle={() => void onToggle()}
      {...(className ? { className } : {})}
    />
  );
}

/** The heart on a project card (ADR-227): the home heart, for a project. */
export function SaveProjectButton({ slug, className }: { slug: string; className?: string }) {
  const { saved, onToggle } = useSavedHome(projectKey(slug));
  return (
    <SaveButton
      saved={saved}
      onToggle={() => void onToggle()}
      {...(className ? { className } : {})}
    />
  );
}

/** "Save home" in the title block of a property page, beside "Add to compare". */
export function SaveHomeAction({ shortId }: { shortId: string }) {
  return <SaveAction itemKey={shortId} />;
}

/** "Save home" on a project page, beside "Ask AI" (ADR-227). */
export function SaveProjectAction({ slug }: { slug: string }) {
  return <SaveAction itemKey={projectKey(slug)} />;
}

function SaveAction({ itemKey }: { itemKey: string }) {
  const translate = useTranslations("saved");
  const { saved, onToggle } = useSavedHome(itemKey);
  return (
    <Button
      variant="secondary"
      size="sm"
      aria-pressed={saved}
      iconStart={<Icon icon={Heart} />}
      onClick={() => void onToggle()}
    >
      {saved ? translate("buttonSaved") : translate("button")}
    </Button>
  );
}

/**
 * Reads the saved homes again each time `version` goes up (the AI chat saved or removed one in words, ADR-228), so
 * every heart on the page shows it. It draws nothing; version 0 reads nothing.
 */
export function SavedSync({ version }: { version: number }) {
  useEffect(() => {
    if (version > 0) void reloadSaved();
  }, [version]);
  return null;
}
