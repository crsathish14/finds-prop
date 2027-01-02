"use client";

/**
 * Sample steps of the builder's project flow, shared by the Builder and Builder team boards (builder posting plan,
 * PR 4). They use the real parts (WizardShell, WizardFooter, the step components, ProjectMedia, ConfirmDialog) with the
 * words of `builderPortal.postProject` and `admin.projectForm` in en.json, and no server. Nothing outside
 * src/design-lab uses this file; the connected pages come with PR 5.
 */
import { useLocale, useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { ProjectMedia, type ProjectMediaGroupName } from "@/components/domain/project-media";
import type {
  ProjectFieldName,
  ProjectFieldValues,
  ProjectFieldsProps,
} from "@/components/domain/project-fields";
import type { ProjectStepOption } from "@/components/domain/project-step-type";
import { WizardFooter } from "@/components/domain/wizard-footer";
import { WizardShell } from "@/components/domain/wizard-shell";
import type { MediaItem } from "@/components/patterns/media-group-field";
import type { Step } from "@/components/patterns/stepper";
import { reconcile } from "@/features/project-editor/form";
import { priceTypesFor, propertyTypesFor } from "@/features/project-editor/rules";
import { formatPerSqft, formatPrice, formatRent } from "@/lib/format";
import { EMPTY as EMPTY_MEDIA, FILLED as FILLED_MEDIA } from "./admin-project-media-demos";

const NOTHING = () => undefined;

export type StepKey = "type" | "place" | "price" | "status" | "media" | "admin" | "review";

const ORDER: StepKey[] = ["type", "place", "price", "status", "media", "admin", "review"];

/** The steps a builder sees, and the one more an admin sees (before the review, so Send stays last). */
function stepKeysOf(admin: boolean): StepKey[] {
  return admin ? ORDER : ORDER.filter((key) => key !== "admin");
}

/** The words of the flow, from en.json: one place for every board. */
export function useBuilderWords() {
  const translate = useTranslations("builderPortal.postProject");
  const form = useTranslations("admin.projectForm");
  const tags = {
    placeholder: form("tags.placeholder"),
    add: form("tags.add"),
    remove: form("tags.remove"),
    suggestions: form("tags.suggestions"),
    full: form("tags.full"),
  };
  return {
    shell: {
      title: translate("shell.title"),
      emphasis: translate("shell.emphasis"),
      editTitle: translate("shell.editTitle"),
      editEmphasis: translate("shell.editEmphasis"),
      description: translate("shell.description"),
      needsAttention: translate("shell.needsAttention"),
      progress: (current: number, total: number, name: string) =>
        translate("shell.progress", { current, total, name }),
    },
    steps: {
      type: { label: translate("steps.type.title"), description: translate("steps.type.text") },
      place: { label: translate("steps.place.title"), description: translate("steps.place.text") },
      price: { label: translate("steps.price.title"), description: translate("steps.price.text") },
      status: {
        label: translate("steps.status.title"),
        description: translate("steps.status.text"),
      },
      media: { label: translate("steps.media.title"), description: translate("steps.media.text") },
      review: {
        label: translate("steps.review.title"),
        description: translate("steps.review.text"),
      },
      admin: { label: translate("steps.admin.title"), description: translate("steps.admin.text") },
    },
    buttons: {
      continue: translate("buttons.continue"),
      back: translate("buttons.back"),
      saveExit: translate("buttons.saveExit"),
      send: translate("buttons.send"),
      sending: translate("buttons.sending"),
      deleteDraft: translate("buttons.deleteDraft"),
      fixThis: translate("buttons.fixThis"),
      edit: translate("buttons.edit"),
    },
    sendFailed: { title: translate("sendFailed.title"), text: translate("sendFailed.text") },
    draftLimit: (count: number) => ({
      title: translate("draftLimit.title", { count }),
      text: translate("draftLimit.text"),
    }),
    optional: form("fields.optional"),
    unset: form("fields.unset"),
    problems: {
      name: form("problems.name"),
      city: form("problems.city"),
      locality: form("problems.locality"),
      projectType: form("problems.projectType"),
      propertyType: form("problems.propertyType"),
      offerType: form("problems.offerType"),
      saleType: form("problems.saleType"),
      status: form("problems.status"),
      possession: form("problems.possession"),
      price: form("problems.price"),
      priceType: form("problems.priceType"),
      area: form("problems.area"),
      reraNumber: form("problems.reraNumber"),
      reraFormat: form("problems.reraFormat"),
      reraReason: form("problems.reraReason"),
    },
    type: {
      title: translate("type.title"),
      intro: translate("type.intro"),
      projectType: translate("type.projectType"),
      propertyType: translate("type.propertyType"),
      offerType: translate("type.offerType"),
      saleType: translate("type.saleType"),
      plotStatus: translate("type.plotStatus"),
      villaType: translate("type.villaType"),
    },
    typeChange: {
      title: translate("typeChange.title"),
      text: (boxes: string) => translate("typeChange.text", { boxes }),
      bhk: translate("typeChange.bhk"),
      confirm: translate("typeChange.confirm"),
      cancel: translate("typeChange.cancel"),
    },
    place: {
      title: translate("place.title"),
      intro: translate("place.intro"),
      name: form("fields.name"),
      nameHint: translate("place.nameHint"),
      city: form("fields.city"),
      locality: form("fields.locality"),
      address: form("fields.address"),
      latitude: form("fields.latitude"),
      longitude: form("fields.longitude"),
      advantages: form("fields.advantages"),
      nearby: form("fields.nearby"),
      unset: form("fields.unset"),
      optional: form("fields.optional"),
      tags,
    },
    price: {
      title: translate("price.title"),
      intro: translate("price.intro"),
      price: form("fields.price"),
      buyersSee: translate("price.buyersSee"),
      buyersSeeEmpty: translate("price.buyersSeeEmpty"),
      priceType: form("fields.priceType"),
      priceTypeHelp: translate("price.priceTypeHelp"),
      unset: translate("price.unset"),
      securityDeposit: form("fields.securityDeposit"),
      securityDepositHint: form("fields.securityDepositHint"),
      maintenancePerMonth: form("fields.maintenancePerMonth"),
      maintenancePerMonthHint: form("fields.maintenancePerMonthHint"),
      areaMin: form("fields.areaMin"),
      areaMax: form("fields.areaMax"),
      bhk: form("fields.bhk"),
      landArea: form("fields.landArea"),
      towerCount: form("fields.towerCount"),
      towerCountHint: form("fields.towerCountHint"),
      floorCount: form("fields.floorCount"),
      floorCountHint: form("fields.floorCountHint"),
      optional: form("fields.optional"),
    },
    status: {
      title: translate("status.title"),
      intro: translate("status.intro"),
      projectStatus: translate("status.projectStatus"),
      possession: form("fields.possession"),
      reraStatus: form("fields.reraStatus"),
      reraNumber: form("fields.reraNumber"),
      reraAppliedOn: form("fields.reraAppliedOn"),
      reraAppliedHint: form("fields.reraAppliedHint"),
      reraAppliedNote: {
        title: translate("status.reraAppliedNote.title"),
        text: translate("status.reraAppliedNote.text"),
      },
      reraReason: form("fields.reraReason"),
      reraReasonHint: form("fields.reraReasonHint"),
      reraNumberHint: form("fields.reraNumberHint"),
      optional: form("fields.optional"),
    },
    media: {
      title: translate("media.title"),
      intro: translate("media.intro"),
      picturesTitle: translate("media.picturesTitle"),
      detailsTitle: translate("media.detailsTitle"),
      contactPhone: form("fields.contactPhone"),
      description: form("fields.description"),
      specifications: form("fields.specifications"),
      amenities: form("fields.amenities"),
      optional: form("fields.optional"),
      tags,
      suggestions: [
        form("amenitySuggestions.clubhouse"),
        form("amenitySuggestions.swimmingPool"),
        form("amenitySuggestions.gym"),
        form("amenitySuggestions.security"),
        form("amenitySuggestions.powerBackup"),
        form("amenitySuggestions.lift"),
      ],
      files: {
        locked: form("media.locked"),
        groups: {
          images: {
            label: form("media.groups.images.label"),
            hint: form("media.groups.images.hint"),
          },
          floorPlans: { label: form("media.groups.floorPlans.label") },
          elevations: { label: form("media.groups.elevations.label") },
          plotImages: { label: form("media.groups.plotImages.label") },
          brochure: { label: form("media.groups.brochure.label") },
        },
        files: {
          add: form("media.files.add"),
          remove: (name: string) => form("media.files.remove", { name }),
          uploading: form("media.files.uploading"),
          removing: form("media.files.removing"),
          full: form("media.files.full"),
        },
        videos: {
          label: form("media.videos.label"),
          hint: form("media.videos.hint"),
          tags: { ...tags, placeholder: form("media.videos.placeholder") },
        },
      },
    },
    review: {
      title: translate("review.title"),
      intro: translate("review.intro"),
      readyTitle: translate("review.readyTitle"),
      readyText: translate("review.readyText"),
      problemsTitle: translate("review.problemsTitle"),
      problemsText: translate("review.problemsText"),
      nextTitle: translate("review.nextTitle"),
      next: translate("review.next"),
    },
    admin: {
      title: translate("admin.title"),
      intro: translate("admin.intro"),
      bannerTitle: (builder: string) => translate("admin.bannerTitle", { builder }),
      bannerText: translate("admin.bannerText"),
      builder: form("fields.builder"),
      builderHint: form("fields.builderHint"),
      unset: form("fields.unset"),
      seoTitle: form("fields.seoTitle"),
      slug: form("fields.slug"),
      slugHint: form("fields.slugHint"),
      slugLockedHint: form("fields.slugLockedHint"),
      seoDescription: form("fields.seoDescription"),
      optional: form("fields.optional"),
      enquiryTitle: form("enquiry.title"),
      enquiryText: form("enquiry.text"),
      enquiryStandard: form("enquiry.standard"),
      trends: {
        title: form("trends.title"),
        description: form("trends.description"),
        month: form("trends.month"),
        price: form("trends.price"),
        monthFormat: form("trends.monthFormat"),
        add: form("trends.add"),
        remove: (month: string) => form("trends.remove", { month }),
        empty: form("trends.empty"),
        full: form("trends.full"),
      },
    },
    drafts: {
      heading: translate("drafts.heading"),
      intro: translate("drafts.intro"),
      untitled: translate("drafts.untitled"),
      saved: (date: string) => translate("drafts.saved", { date }),
      daysLeft: (count: number) => translate("drafts.daysLeft", { count }),
      continue: translate("drafts.continue"),
      limit: translate("drafts.limit"),
    },
    options: {
      projectType: {
        residential: form("options.projectType.residential"),
        commercial: form("options.projectType.commercial"),
      },
      propertyType: {
        apartment: form("options.propertyType.apartment"),
        villa: form("options.propertyType.villa"),
        plot: form("options.propertyType.plot"),
        vacant_land: form("options.propertyType.vacantLand"),
        flat: form("options.propertyType.flat"),
        office: form("options.propertyType.office"),
        co_working: form("options.propertyType.coWorking"),
      } as Record<string, string>,
      offerType: { sale: form("options.offerType.sale"), rent: form("options.offerType.rent") },
      saleType: { new: form("options.saleType.new"), resale: form("options.saleType.resale") },
      plotStatus: {
        investment: form("options.plotStatus.investment"),
        ready_to_build: form("options.plotStatus.readyToBuild"),
      },
      villaType: {
        duplex: form("options.villaType.duplex"),
        row_house: form("options.villaType.rowHouse"),
        individual: form("options.villaType.individual"),
      },
      rera: {
        registered: form("options.rera.registered"),
        applied: form("options.rera.applied"),
        not_applicable: form("options.rera.notApplicable"),
      },
      status: {
        new_launch: form("options.status.newLaunch"),
        under_construction: form("options.status.underConstruction"),
        ready_to_move: form("options.status.readyToMove"),
      },
      priceType: {
        per_sqft: {
          label: translate("price.priceTypes.perSqft"),
          hint: form("options.priceType.perSqft"),
        },
        basic: {
          label: translate("price.priceTypes.basic"),
          hint: form("options.priceType.basic"),
        },
        all_inclusive: {
          label: translate("price.priceTypes.allInclusive"),
          hint: form("options.priceType.allInclusive"),
        },
        rent_per_month: {
          label: translate("price.priceTypes.rentPerMonth"),
          hint: form("options.priceType.rentPerMonth"),
        },
        rent_per_sqft_month: {
          label: translate("price.priceTypes.rentPerSqftMonth"),
          hint: form("options.priceType.rentPerSqftMonth"),
        },
      } as Record<string, { label: string; hint: string }>,
      hints: {
        residential: translate("type.hints.residential"),
        commercial: translate("type.hints.commercial"),
        sale: translate("type.hints.sale"),
        rent: translate("type.hints.rent"),
        new_launch: translate("status.hints.newLaunch"),
        under_construction: translate("status.hints.underConstruction"),
        ready_to_move: translate("status.hints.readyToMove"),
        registered: translate("status.reraHints.registered"),
        applied: translate("status.reraHints.applied"),
        not_applicable: translate("status.reraHints.notApplicable"),
      } as Record<string, string>,
    },
  };
}

const CITIES = ["Chennai", "Coimbatore", "Madurai", "Tiruchirappalli"];

/** The choices each step offers for what is chosen so far (ADR-148), worded from en.json. */
export function useStepOptions(values: ProjectFieldValues) {
  const words = useBuilderWords();
  const { options } = words;
  const card = (value: string, label: string): ProjectStepOption => {
    const hint = options.hints[value];
    return hint ? { value, label, hint } : { value, label };
  };
  return {
    cities: CITIES.map((city) => ({ value: city, label: city })),
    type: {
      projectTypes: [
        card("residential", options.projectType.residential),
        card("commercial", options.projectType.commercial),
      ],
      propertyTypes: propertyTypesFor(values.projectType).map((type) =>
        card(type, options.propertyType[type] ?? type),
      ),
      offerTypes: [card("sale", options.offerType.sale), card("rent", options.offerType.rent)],
      saleTypes: [card("new", options.saleType.new), card("resale", options.saleType.resale)],
      plotStatuses: [
        card("investment", options.plotStatus.investment),
        card("ready_to_build", options.plotStatus.ready_to_build),
      ],
      villaTypes: [
        card("duplex", options.villaType.duplex),
        card("row_house", options.villaType.row_house),
        card("individual", options.villaType.individual),
      ],
    },
    priceTypes: priceTypesFor(values.projectType, values.offerType).map((type) => ({
      value: type,
      label: options.priceType[type]?.label ?? type,
      ...(options.priceType[type]?.hint ? { hint: options.priceType[type].hint } : {}),
    })),
    status: {
      statuses: [
        card("new_launch", options.status.new_launch),
        card("under_construction", options.status.under_construction),
        card("ready_to_move", options.status.ready_to_move),
      ],
      reraStatuses: [
        card("registered", options.rera.registered),
        card("applied", options.rera.applied),
        card("not_applicable", options.rera.not_applicable),
      ],
    },
    builders: [
      { value: "b1", label: "Kadal Homes" },
      { value: "b2", label: "Nila Habitats" },
      { value: "b3", label: "Thendral Estates" },
    ],
  };
}

/** The line "Buyers will see: ..." a page works out from the typed price (ADR-148): null while there is no price. */
export function useBuyersSee(values: ProjectFieldValues): string | null {
  const everything = useTranslations();
  const locale = useLocale();
  const words = useBuilderWords();
  const rupees = Number(values.price.replace(/[,\s]/g, ""));
  if (!Number.isFinite(rupees) || rupees <= 0) return null;
  const translate = (key: string, input?: Record<string, string | number>) =>
    everything(key as never, input as never);
  const amount =
    values.priceType === "per_sqft" || values.priceType === "rent_per_sqft_month"
      ? formatPerSqft(translate, locale, rupees)
      : values.offerType === "rent"
        ? formatRent(translate, locale, rupees)
        : formatPrice(translate, locale, rupees);
  const label = words.options.priceType[values.priceType]?.label;
  return label ? `${amount} · ${label}` : amount;
}

/** The values a page holds for one project: a box changes, and what it clears is cleared (reconcile). */
export function useProjectValues(initial: ProjectFieldValues) {
  const [values, setValues] = useState(initial);
  const onChange: ProjectFieldsProps["onChange"] = <Name extends ProjectFieldName>(
    name: Name,
    value: ProjectFieldValues[Name],
  ) => setValues((now) => reconcile({ ...now, [name]: value }));
  return { values, setValues, onChange };
}

/** Pictures for the media step: a new draft has none, a saved one has a few. */
function useMediaItems(filled: boolean) {
  const [items, setItems] = useState<Record<ProjectMediaGroupName, MediaItem[]>>(
    filled ? FILLED_MEDIA : EMPTY_MEDIA,
  );
  const [links, setLinks] = useState<string[]>(
    filled ? ["https://www.example.com/watch/tour"] : [],
  );
  return { items, setItems, links, setLinks };
}

let counter = 0;
const nextId = () => `sample-${(counter += 1)}`;

/** The media box the way a page builds it: a chosen file shows up as done at once. */
export function SampleProjectMedia({
  filled,
  disabled = false,
}: {
  filled: boolean;
  disabled?: boolean;
}) {
  const words = useBuilderWords();
  const { items, setItems, links, setLinks } = useMediaItems(filled);
  return (
    <ProjectMedia
      groups={{
        images: { items: items.images },
        floorPlans: { items: items.floorPlans },
        elevations: { items: items.elevations },
        plotImages: { items: items.plotImages },
        brochure: { items: items.brochure },
      }}
      videos={links}
      disabled={disabled}
      words={words.media.files}
      onFiles={(group, files) =>
        setItems((now) => ({
          ...now,
          [group]: [
            ...now[group],
            ...files.map((file): MediaItem => ({
              id: nextId(),
              name: file.name,
              kind: file.type.startsWith("image/") ? "image" : "file",
              stage: "done",
            })),
          ],
        }))
      }
      onRemove={(group, id) =>
        setItems((now) => ({ ...now, [group]: now[group].filter((item) => item.id !== id) }))
      }
      onVideosChange={setLinks}
    />
  );
}

type WizardProps = {
  current: StepKey;
  /** The admin's flow has one more step. */
  admin?: boolean;
  /** Steps marked "Needs attention". */
  errorAt?: StepKey[];
  /** Editing a project that exists: the title says so. */
  edit?: boolean;
  /** Above the card's steps: the editing banner of an admin. */
  banner?: ReactNode;
  alert?: ReactNode;
  submitting?: boolean;
  /** The footer on a board sits in the flow; on a whole page it would be the fixed bar. */
  inline?: boolean;
  children: ReactNode;
};

/** The look of the footer on a board: in the flow, not fixed to the screen. */
const INLINE_FOOTER = "static z-auto border-line bg-transparent px-0 pt-6 pb-0 shadow-none md:pt-6";
const INLINE_SHELL = "pb-6 md:pb-6";

let wizardCounter = 0;

/** The wizard's frame with the real shell, stepper and footer. Each frame on a board gets its own heading id. */
export function BuilderWizard({
  current,
  admin = false,
  errorAt = [],
  edit = false,
  banner,
  alert,
  submitting = false,
  inline = true,
  children,
}: WizardProps) {
  const words = useBuilderWords();
  const [titleId] = useState(() => `builder-wizard-${(wizardCounter += 1)}`);
  const keys = stepKeysOf(admin);
  const position = keys.indexOf(current);
  const steps: Step[] = keys.map((key, index) => ({
    label: words.steps[key].label,
    description: words.steps[key].description,
    state: errorAt.includes(key)
      ? "error"
      : index < position
        ? "done"
        : index === position
          ? "current"
          : "upcoming",
    ...(errorAt.includes(key) ? { stateLabel: words.shell.needsAttention } : {}),
  }));
  const last = current === "review";
  return (
    <div className="flex flex-col">
      {banner ? (
        <div className="mx-auto w-full max-w-(--container-max) px-gutter pt-6">{banner}</div>
      ) : null}
      <WizardShell
        title={edit ? words.shell.editTitle : words.shell.title}
        emphasis={edit ? words.shell.editEmphasis : words.shell.emphasis}
        titleAs={inline ? "h2" : "h1"}
        titleId={titleId}
        description={words.shell.description}
        steps={steps}
        progressLabel={words.shell.progress(position + 1, keys.length, words.steps[current].label)}
        className={inline ? INLINE_SHELL : ""}
        {...(alert ? { alert } : {})}
        footer={
          <WizardFooter
            className={inline ? INLINE_FOOTER : ""}
            {...(position > 0 ? { back: { label: words.buttons.back, onClick: NOTHING } } : {})}
            saveDraft={{ label: words.buttons.saveExit, onClick: NOTHING }}
            next={
              last
                ? {
                    label: submitting ? words.buttons.sending : words.buttons.send,
                    onClick: NOTHING,
                    kind: "submit",
                    loading: submitting,
                  }
                : { label: words.buttons.continue, onClick: NOTHING, kind: "continue" }
            }
          />
        }
      >
        {children}
      </WizardShell>
    </div>
  );
}
