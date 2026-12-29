"use client";

import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { ProjectSaveBar } from "@/components/domain/project-save-bar";
import { SiteContentLayout } from "@/components/domain/site-content-layout";
import {
  SiteFooterFields,
  type SiteFooterFieldsWords,
  type SiteFooterValues,
} from "@/components/domain/site-footer-fields";
import { SiteFooterPreview } from "@/components/domain/site-footer-preview";
import { Alert } from "@/components/patterns/alert";
import { FOOTER_GROUPS_MAX, FOOTER_GROUP_LINKS_MAX, FOOTER_PAGE_LINKS_MAX } from "./constants";
import {
  footerPayloadOf,
  footerPictureOf,
  footerProblemsOf,
  linkRowsOf,
  type FooterFormValues,
  type Problems,
  type StandardFooter,
} from "./form";
import {
  useLinkListWords,
  useSaveFlow,
  useScrollToProblems,
  useSiteContentFrame,
  type SaveContent,
} from "./save-flow.client";

export type FooterFormProps = {
  /** Where the boxes start: what is saved, or, with no links saved, the links visitors see today (see `footerFormOf`). */
  initial: FooterFormValues;
  /** What the public footer shows when nothing is saved: for the empty boxes and the picture. */
  standard: StandardFooter;
  /** The save action. */
  save: SaveContent;
};

const NO_PROBLEMS: Problems = {};

const startOf = (initial: FooterFormValues): SiteFooterValues => ({
  about: initial.about,
  phone: initial.phone,
  email: initial.email,
  address: initial.address,
  groups: initial.groups.map((group, index) => ({
    id: `group-${index + 1}`,
    heading: group.heading,
    links: linkRowsOf(group.links, `group-${index + 1}-link`),
  })),
  social: { ...initial.social },
  pageLinks: linkRowsOf(initial.pageLinks, "page"),
  copyright: initial.copyright,
});

/** The values the save sends: the rows without their ids. */
const valuesOf = (values: SiteFooterValues): FooterFormValues => ({
  ...values,
  groups: values.groups.map((group) => ({ heading: group.heading, links: group.links })),
});

/**
 * The admin's Footer page (S7-T10, FR-ADM-10): the about text, the contact details, the link groups, the social links, the page
 * links and the copyright line beside a live picture of the footer. It works like the Header page: it keeps what is typed, sends it to the save
 * action, shows the server's problems on their boxes, and Discard puts the boxes back to what was loaded.
 */
export function FooterForm({ initial, standard, save }: FooterFormProps) {
  const translate = useTranslations("admin.siteContent");
  const frame = useSiteContentFrame("footer");
  const linkWords = useLinkListWords();
  const flow = useSaveFlow(save, {
    title: translate("footer.saved.title"),
    text: translate("footer.saved.text"),
  });
  const [values, setValues] = useState<SiteFooterValues>(() => startOf(initial));
  const [problems, setProblems] = useState<Problems>(NO_PROBLEMS);
  const alertAt = useScrollToProblems(problems);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (flow.saving) return;
    setProblems(await flow.submit(footerPayloadOf(valuesOf(values))));
  };

  const socialNames = {
    facebook: translate("footer.social.facebook"),
    twitter: translate("footer.social.twitter"),
    linkedin: translate("footer.social.linkedin"),
    youtube: translate("footer.social.youtube"),
    instagram: translate("footer.social.instagram"),
    whatsapp: translate("footer.social.whatsapp"),
  };
  const words: SiteFooterFieldsWords = {
    contact: {
      title: translate("footer.contact.title"),
      description: translate("footer.contact.text"),
    },
    groups: {
      title: translate("footer.groups.title"),
      description: translate("footer.groups.text"),
      heading: translate("footer.groups.heading"),
      add: translate("footer.groups.add"),
      remove: translate("footer.groups.remove"),
      moveUp: linkWords.moveUp,
      moveDown: linkWords.moveDown,
      full: translate("footer.groups.full"),
    },
    social: {
      title: translate("footer.social.title"),
      description: translate("footer.social.text"),
      networks: socialNames,
    },
    pageLinks: {
      title: translate("footer.pageLinks.title"),
      description: translate("footer.pageLinks.text"),
    },
    about: translate("footer.about"),
    phone: translate("footer.phone"),
    email: translate("footer.email"),
    address: translate("footer.address"),
    copyright: translate("footer.copyright"),
    optional: frame.optional,
    linkList: linkWords,
  };

  const found = footerProblemsOf(problems, values.groups, values.pageLinks);
  const count = Object.keys(problems).length;
  const picture = footerPictureOf(valuesOf(values), standard);

  return (
    <form onSubmit={submit} noValidate>
      <SiteContentLayout
        title={translate("footer.title")}
        description={translate("footer.description")}
        tabs={frame.tabs}
        tabsLabel={frame.tabsLabel}
        previewLabel={frame.previewLabel}
        preview={
          <SiteFooterPreview
            brandName={picture.brandName}
            {...(picture.about ? { about: picture.about } : {})}
            contacts={picture.contacts}
            groups={picture.groups}
            social={picture.social.map((network) => socialNames[network])}
            {...(picture.legalLabels ? { legalLabels: picture.legalLabels } : {})}
            {...(picture.gstin ? { gstin: picture.gstin } : {})}
            copyright={picture.copyright}
          />
        }
        top={
          count > 0 ? (
            <div ref={alertAt} tabIndex={-1}>
              <Alert tone="danger" title={translate("problems.title", { count })}>
                {translate("problems.text")}
              </Alert>
            </div>
          ) : null
        }
        footer={
          <ProjectSaveBar
            note={frame.saveNote}
            words={frame.saveWords}
            saving={flow.saving}
            onCancel={() => {
              setValues(startOf(initial));
              setProblems(NO_PROBLEMS);
            }}
          />
        }
      >
        <SiteFooterFields
          values={values}
          errors={found}
          onChange={setValues}
          groupsMax={FOOTER_GROUPS_MAX}
          groupLinksMax={FOOTER_GROUP_LINKS_MAX}
          pageLinksMax={FOOTER_PAGE_LINKS_MAX}
          disabled={flow.saving}
          words={words}
        />
      </SiteContentLayout>
    </form>
  );
}
