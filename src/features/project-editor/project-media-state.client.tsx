"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import type { ProjectMediaGroupName } from "@/components/domain/project-media";
import type { MediaItem } from "@/components/patterns/media-group-field";
import { QUALITY_FLOOR_DETAILED } from "@/lib/image-reduce";
import { useImageReduce } from "@/lib/use-image-reduce";
import { MEDIA_MAX } from "./constants";
import {
  fileProblem,
  itemOfPath,
  mediaOf,
  MEDIA_GROUPS,
  MEDIA_MAX_BYTES,
  MEDIA_MAX_MEGABYTES,
  uploadPath,
} from "./form";
import { createMediaStorage, type MediaStorage } from "./media-storage";
import type { ProjectEditView } from "./view";

/** What becomes of a chosen picture before it is sent: the file to send, left out by the person, or not a picture the site takes. */
type PreparedAnswer = { kind: "file"; file: File } | { kind: "skipped" } | { kind: "refused" };

let counter = 0;
const nextId = () => `upload-${(counter += 1)}`;

/**
 * The pictures and files of one project as the steps hold them (S7-T02 part C, builder posting plan PR 5): chosen
 * files go to the project's folder in the media bucket at once (the folder is named for the project's id, so a project
 * must exist), a picture over the limit waits for the person's answer to "lower the quality to fit?", and a file taken
 * out of a saved project leaves the bucket only after the next save. Nothing here saves the project: the page reads
 * `pathsToSend()` when it saves a step and calls `afterSave()` when that worked.
 */
export function useProjectMediaState(input: {
  projectId: string | null;
  project: ProjectEditView | null;
  mediaBaseUrl: string;
  storage?: MediaStorage | undefined;
}) {
  const { projectId, project, mediaBaseUrl, storage: givenStorage } = input;
  const translate = useTranslations("admin.projectForm");
  const storageRef = useRef<MediaStorage | null>(givenStorage ?? null);
  const storage = () => (storageRef.current ??= createMediaStorage());
  // A picture over the limit is not refused: the person may lower its quality to fit (the hidden data is taken out first).
  const reducer = useImageReduce({ limitBytes: MEDIA_MAX_BYTES });
  const planReducer = useImageReduce({
    limitBytes: MEDIA_MAX_BYTES,
    qualityFloor: QUALITY_FLOOR_DETAILED,
  });
  const [deciding, setDeciding] = useState<ProjectMediaGroupName | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const waiting = useRef<{
    source: typeof reducer;
    resolve: (answer: PreparedAnswer) => void;
  } | null>(null);
  const [videos, setVideos] = useState<string[]>(project?.videos ?? []);
  const [media, setMedia] = useState(() => mediaOf(mediaBaseUrl, project));
  // Paths that were saved with the project and have since been taken out of a group; removed from the bucket after the next save.
  const removedSaved = useRef<Set<string>>(new Set());
  const savedPaths = useRef<Set<string>>(
    new Set(MEDIA_GROUPS.flatMap((group) => media[group].map((item) => item.id))),
  );

  const patchItem = (group: ProjectMediaGroupName, id: string, next: MediaItem | null) =>
    setMedia((now) => ({
      ...now,
      [group]: now[group].flatMap((item) => (item.id === id ? (next ? [next] : []) : [item])),
    }));

  /**
   * A picture goes through two steps before it is sent: its hidden data comes out, and one still over the limit is
   * not refused but waits for the person's answer. Floor plans keep a higher quality floor so their text stays
   * readable. The answer is the file to send, "skipped" (the person chose another), or "refused".
   */
  const prepare = (group: ProjectMediaGroupName, file: File): Promise<PreparedAnswer> => {
    const run = () =>
      new Promise<PreparedAnswer>((resolve) => {
        const source = group === "floorPlans" ? planReducer : reducer;
        waiting.current = { source, resolve };
        setDeciding(group);
        void source
          .choose(file, (ready) => {
            waiting.current = null;
            setDeciding(null);
            resolve({ kind: "file", file: ready });
          })
          .then((refused) => {
            if (refused === null) return;
            waiting.current = null;
            setDeciding(null);
            resolve({ kind: "refused" });
          });
      });
    // One picture is decided at a time, also when files are chosen in two groups together: the next waits its turn.
    const turn = queue.current.then(run);
    queue.current = turn.then(
      () => undefined,
      () => undefined,
    );
    return turn;
  };

  const addFiles = async (group: ProjectMediaGroupName, files: File[]) => {
    if (projectId === null) return;
    const max = group === "brochure" ? 1 : MEDIA_MAX;
    const used = media[group].filter((item) => item.stage !== "error").length;
    for (const picked of files.slice(0, Math.max(0, max - used))) {
      let file = picked;
      if (group !== "brochure") {
        const answer = await prepare(group, picked);
        if (answer.kind === "skipped") continue;
        if (answer.kind === "refused") {
          setMedia((now) => ({
            ...now,
            [group]: [
              ...now[group],
              {
                id: nextId(),
                name: picked.name,
                kind: "image",
                stage: "error",
                error: translate("media.errors.type"),
              },
            ],
          }));
          continue;
        }
        file = answer.file;
      }
      const id = nextId();
      const kind = file.type.startsWith("image/") ? "image" : "file";
      const problem = fileProblem(file, group);
      if (problem) {
        const error =
          problem === "type"
            ? translate("media.errors.type")
            : translate("media.errors.size", { size: MEDIA_MAX_MEGABYTES });
        setMedia((now) => ({
          ...now,
          [group]: [...now[group], { id, name: file.name, kind, stage: "error", error }],
        }));
        continue;
      }
      const path = uploadPath(projectId, crypto.randomUUID(), file, group);
      setMedia((now) => ({
        ...now,
        [group]: [...now[group], { id, name: file.name, kind, stage: "uploading" }],
      }));
      const sent = await storage().upload(path, file);
      if (sent) patchItem(group, id, itemOfPath(mediaBaseUrl, path));
      else
        patchItem(group, id, {
          id,
          name: file.name,
          kind,
          stage: "error",
          error: translate("media.errors.upload"),
        });
    }
  };

  const removeFile = (group: ProjectMediaGroupName, id: string) => {
    const item = media[group].find((one) => one.id === id);
    if (!item) return;
    patchItem(group, id, null);
    if (item.stage !== "done") return;
    // A file saved with the project goes from the bucket after the next save (the page still shows it until then);
    // one added in this visit is not in any saved project, so it goes now.
    if (savedPaths.current.has(item.id)) removedSaved.current.add(item.id);
    else void storage().remove([item.id]);
  };

  const uploading = MEDIA_GROUPS.some((group) =>
    media[group].some((item) => item.stage === "uploading"),
  );

  /** The paths now in each group, as a save sends them (finished files only). */
  const pathsToSend = (): Record<ProjectMediaGroupName, string[]> =>
    Object.fromEntries(
      MEDIA_GROUPS.map((group) => [
        group,
        media[group].filter((item) => item.stage === "done").map((item) => item.id),
      ]),
    ) as Record<ProjectMediaGroupName, string[]>;

  /** What the saved project holds now is what the page shows; files taken out of it can leave the bucket. */
  const afterSave = async () => {
    const gone = [...removedSaved.current];
    removedSaved.current = new Set();
    savedPaths.current = new Set(
      MEDIA_GROUPS.flatMap((group) =>
        media[group].filter((item) => item.stage === "done").map((item) => item.id),
      ),
    );
    if (gone.length > 0) await storage().remove(gone);
  };

  const hasMedia =
    videos.length > 0 ||
    MEDIA_GROUPS.some((group) => media[group].some((item) => item.stage === "done"));

  /** What `ProjectMedia` needs to show the "lower the quality?" question while one is waiting. */
  const reduce = deciding
    ? {
        group: deciding,
        flow: {
          prompt: (deciding === "floorPlans" ? planReducer : reducer).prompt,
          onReduce: () => void (deciding === "floorPlans" ? planReducer : reducer).reduce(),
          onUse: (deciding === "floorPlans" ? planReducer : reducer).use,
          onChooseAnother: () => {
            // The picture is left out; the group's own picker opens again.
            const open = waiting.current;
            waiting.current = null;
            open?.source.dismiss();
            open?.resolve({ kind: "skipped" });
            setDeciding(null);
          },
        },
      }
    : null;

  return {
    media,
    videos,
    setVideos,
    uploading,
    hasMedia,
    reduce,
    addFiles,
    removeFile,
    pathsToSend,
    afterSave,
  };
}
