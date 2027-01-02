"use client";

import { useLocale, useTranslations } from "next-intl";
import type { ProjectFieldName, ProjectFieldValues } from "@/components/domain/project-fields";
import { formatPerSqft, formatPrice, formatRent } from "@/lib/format";
import type { ProjectProblem } from "./form";

/** The words of the flow, from en.json: one place for the pages and for the Design Lab boards. */
export function useWizardWords() {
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
      editDescription: translate("shell.editDescription"),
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
    toast: {
      draftSaved: {
        title: translate("toast.draftSaved.title"),
        text: translate("toast.draftSaved.text"),
      },
      sent: { title: translate("toast.sent.title"), text: translate("toast.sent.text") },
      changesSent: {
        title: translate("toast.changesSent.title"),
        text: translate("toast.changesSent.text"),
      },
      deleted: { title: translate("toast.deleted.title"), text: translate("toast.deleted.text") },
    },
    deleteDraft: {
      title: translate("deleteDraft.title"),
      text: (name: string) => translate("deleteDraft.text", { name }),
      confirm: translate("deleteDraft.confirm"),
      cancel: translate("deleteDraft.cancel"),
    },
    checkThis: {
      title: translate("ai.check.title"),
      text: (names: string) => translate("ai.check.text", { names }),
      reviewTitle: translate("ai.check.reviewTitle"),
      reviewText: (names: string) => translate("ai.check.reviewText", { names }),
    },
    reapproval: {
      title: translate("review.reapproval.title"),
      text: translate("review.reapproval.text"),
    },
    fieldLabels: {
      name: form("fields.name"),
      builderId: form("fields.builder"),
      projectType: form("fields.projectType"),
      propertyType: form("fields.propertyType"),
      offerType: form("fields.offerType"),
      saleType: form("fields.saleType"),
      plotStatus: form("fields.plotStatus"),
      villaType: form("fields.villaType"),
      projectStatus: form("fields.projectStatus"),
      price: form("fields.price"),
      priceType: form("fields.priceType"),
      securityDeposit: form("fields.securityDeposit"),
      maintenancePerMonth: form("fields.maintenancePerMonth"),
      areaMinSqft: form("fields.areaMin"),
      areaMaxSqft: form("fields.areaMax"),
      bhkOptions: form("fields.bhk"),
      landAreaAcres: form("fields.landArea"),
      towerCount: form("fields.towerCount"),
      floorCount: form("fields.floorCount"),
      possessionDate: form("fields.possession"),
      contactPhone: form("fields.contactPhone"),
      city: form("fields.city"),
      locality: form("fields.locality"),
      address: form("fields.address"),
      latitude: form("fields.latitude"),
      longitude: form("fields.longitude"),
      advantages: form("fields.advantages"),
      nearby: form("fields.nearby"),
      reraStatus: form("fields.reraStatus"),
      reraAppliedOn: form("fields.reraAppliedOn"),
      reraNumber: form("fields.reraNumber"),
      reraNotApplicableReason: form("fields.reraReason"),
      description: form("fields.description"),
      specifications: form("fields.specifications"),
      amenities: form("fields.amenities"),
      seoTitle: form("fields.seoTitle"),
      slug: form("fields.slug"),
      seoDescription: form("fields.seoDescription"),
    } satisfies Record<ProjectFieldName, string>,
    sendFailed: { title: translate("sendFailed.title"), text: translate("sendFailed.text") },
    draftLimit: (count: number) => ({
      title: translate("draftLimit.title", { count }),
      text: translate("draftLimit.text"),
    }),
    optional: form("fields.optional"),
    unset: form("fields.unset"),
    problems: {
      name: form("problems.name"),
      builder: form("problems.builder"),
      city: form("problems.city"),
      locality: form("problems.locality"),
      projectType: form("problems.projectType"),
      propertyType: form("problems.propertyType"),
      offerType: form("problems.offerType"),
      saleType: form("problems.saleType"),
      plotStatus: form("problems.plotStatus"),
      villaType: form("problems.villaType"),
      status: form("problems.status"),
      possession: form("problems.possession"),
      price: form("problems.price"),
      priceType: form("problems.priceType"),
      rentAmount: form("problems.rentAmount"),
      area: form("problems.area"),
      areaRange: form("problems.areaRange"),
      towers: form("problems.towers"),
      floors: form("problems.floors"),
      reraNumber: form("problems.reraNumber"),
      reraFormat: form("problems.reraFormat"),
      reraReason: form("problems.reraReason"),
    } satisfies Record<ProjectProblem, string>,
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
      area: translate("typeChange.area"),
      towers: translate("typeChange.towers"),
      rent: translate("typeChange.rent"),
      priceType: translate("typeChange.priceType"),
      status: translate("typeChange.status"),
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
      wait: form("media.wait"),
      extrasOptional: form("extras.optional"),
      plotPhotos: {
        label: form("media.groups.plotPhotos.label"),
        hint: form("media.groups.plotPhotos.hint"),
      },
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
      trendErrors: {
        monthMissing: form("trends.errors.monthMissing"),
        monthTwice: form("trends.errors.monthTwice"),
        priceMissing: form("trends.errors.priceMissing"),
        priceNumber: form("trends.errors.priceNumber"),
        priceRange: form("trends.errors.priceRange"),
      },
      trendsFix: form("trends.fix"),
      startTitle: translate("admin.startTitle"),
      startText: translate("admin.startText"),
      save: form("save.save"),
      saving: form("save.saving"),
      saved: { title: form("toast.saved.title"), text: form("toast.saved.text") },
    },
    drafts: {
      heading: translate("drafts.heading"),
      intro: translate("drafts.intro"),
      untitled: translate("drafts.untitled"),
      emptyTitle: translate("drafts.empty.title"),
      emptyText: translate("drafts.empty.text"),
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

/** The line "Buyers will see: ..." worked out from the typed price (ADR-148): null while there is no price. */
export function useBuyersSee(values: ProjectFieldValues): string | null {
  const everything = useTranslations();
  const locale = useLocale();
  const words = useWizardWords();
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

/** The words of the flow as one value: what `useWizardWords` returns. */
export type WizardWords = ReturnType<typeof useWizardWords>;

/** The label of a box for a problem line ("RERA number: ..."). */
export function fieldLabelOf(words: WizardWords, name: ProjectFieldName): string {
  return words.fieldLabels[name];
}
