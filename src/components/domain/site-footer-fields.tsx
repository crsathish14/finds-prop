/**
 * SiteFooterFields: the boxes of the admin's Footer page: the about text, the contact details, the link groups, the
 * social links, the page links and the copyright line.
 * Purpose: what the admin types to change the footer of every public page (S7-T10, FR-ADM-10; groups, social links and
 *   page links from ADR-265). Owner: design system. It holds no state: the page keeps the values and the errors and
 *   passes the words, already translated. An empty box is left out of the footer, or replaced by the standard line
 *   where there is one (BR-81).
 * Props: values ({ about, phone, email, address, groups, social, pageLinks, copyright }; a group is { id, heading,
 *   links }, links are rows with an id the page keeps; social has one address per network), errors (the message of
 *   each box with a problem, by box; groups by group id, then heading or links by row id; social by network;
 *   pageLinks by row id), onChange (the new values), groupsMax, groupLinksMax, pageLinksMax, disabled (while saving),
 *   words (the headings, labels and the link list's words), className.
 * Responsive: cards stacked one above the other; phone and email sit side by side from 768 px, and the about text and
 *   address take the full width. A group's heading and its three buttons share a row from 768 px.
 * Accessibility: every box has a visible label or a name tied to it (a group is named "Group heading 2", its link rows
 *   by place); the buttons say which group they move or remove ("Move up: Explore"); reordering needs no dragging;
 *   errors are read with the box and also show an icon.
 * States: standard (two groups), empty (no groups), full (6 groups), with errors, saving (all disabled).
 * Dependencies: FormSection, FormField, LinkListField, Input, Textarea, Button, IconButton, Icon, cn. Tests:
 *   site-content-parts.test.tsx; Design Lab "Site content" (S7-T10).
 * UX reference: admin-cms screen (#footer: About and contact, Links); groups, social links and page links are the
 *   additions approved on 23 Dec 2026 (ADR-265).
 */
import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { FormField } from "@/components/patterns/form-field";
import { FormSection } from "@/components/patterns/form-section";
import {
  LinkListField,
  type LinkListWords,
  type LinkRow,
  type LinkRowErrors,
} from "@/components/patterns/link-list-field";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/cn";

/** The networks the footer can show, in the order it shows them. */
const SOCIAL_NETWORKS = [
  "facebook",
  "twitter",
  "linkedin",
  "youtube",
  "instagram",
  "whatsapp",
] as const;
type SiteFooterNetwork = (typeof SOCIAL_NETWORKS)[number];

type SiteFooterGroup = { id: string; heading: string; links: LinkRow[] };

type SiteFooterValues = {
  about: string;
  phone: string;
  email: string;
  address: string;
  groups: SiteFooterGroup[];
  social: Record<SiteFooterNetwork, string>;
  pageLinks: LinkRow[];
  copyright: string;
};

type SiteFooterTextField = "about" | "phone" | "email" | "address" | "copyright";

type SiteFooterGroupErrors = { heading?: string; links?: Record<string, LinkRowErrors> };

type SiteFooterErrors = Partial<Record<SiteFooterTextField, string>> & {
  groups?: Record<string, SiteFooterGroupErrors>;
  social?: Partial<Record<SiteFooterNetwork, string>>;
  pageLinks?: Record<string, LinkRowErrors>;
};

type SiteFooterFieldsWords = {
  contact: { title: string; description: string };
  groups: {
    title: string;
    description: string;
    /** Names a group box with its place: "Group heading" makes "Group heading 2". */
    heading: string;
    add: string;
    remove: string;
    moveUp: string;
    moveDown: string;
    /** Shown when the list is full. */
    full: string;
  };
  social: { title: string; description: string; networks: Record<SiteFooterNetwork, string> };
  pageLinks: { title: string; description: string };
  about: string;
  phone: string;
  email: string;
  address: string;
  copyright: string;
  /** "(optional)". */
  optional: string;
  linkList: LinkListWords;
};

type SiteFooterFieldsProps = {
  values: SiteFooterValues;
  errors?: SiteFooterErrors;
  onChange: (values: SiteFooterValues) => void;
  groupsMax: number;
  groupLinksMax: number;
  pageLinksMax: number;
  disabled?: boolean;
  words: SiteFooterFieldsWords;
  className?: string;
};

const LIMITS = {
  about: 400,
  address: 200,
  phone: 30,
  email: 254,
  copyright: 200,
  heading: 60,
  social: 2000,
};

function SiteFooterFields({
  values,
  errors = {},
  onChange,
  groupsMax,
  groupLinksMax,
  pageLinksMax,
  disabled = false,
  words,
  className,
}: SiteFooterFieldsProps) {
  const set = (patch: Partial<SiteFooterValues>) => onChange({ ...values, ...patch });
  const optional = { optionalLabel: words.optional };
  const problem = (name: SiteFooterTextField) => {
    const message = errors[name];
    return message ? { error: message } : {};
  };
  const changeGroup = (id: string, patch: Partial<Omit<SiteFooterGroup, "id">>) =>
    set({
      groups: values.groups.map((group) => (group.id === id ? { ...group, ...patch } : group)),
    });
  const moveGroup = (index: number, by: -1 | 1) => {
    const target = index + by;
    if (target < 0 || target >= values.groups.length) return;
    const next = [...values.groups];
    const moved = next[index];
    const other = next[target];
    if (!moved || !other) return;
    next[index] = other;
    next[target] = moved;
    set({ groups: next });
  };
  const groupsFull = values.groups.length >= groupsMax;
  return (
    <div data-slot="site-footer-fields" className={cn("flex flex-col gap-6", className)}>
      <FormSection
        id="footer-contact"
        title={words.contact.title}
        description={words.contact.description}
      >
        <div className="grid gap-5 md:grid-cols-2">
          <FormField
            label={words.about}
            className="md:col-span-2"
            {...optional}
            {...problem("about")}
          >
            <Textarea
              value={values.about}
              disabled={disabled}
              maxLength={LIMITS.about}
              rows={4}
              onChange={(event) => set({ about: event.target.value })}
            />
          </FormField>
          <FormField label={words.phone} {...optional} {...problem("phone")}>
            <Input
              value={values.phone}
              disabled={disabled}
              maxLength={LIMITS.phone}
              inputMode="tel"
              autoComplete="off"
              onChange={(event) => set({ phone: event.target.value })}
            />
          </FormField>
          <FormField label={words.email} {...optional} {...problem("email")}>
            <Input
              type="email"
              value={values.email}
              disabled={disabled}
              maxLength={LIMITS.email}
              autoComplete="off"
              autoCapitalize="none"
              onChange={(event) => set({ email: event.target.value })}
            />
          </FormField>
          <FormField
            label={words.address}
            className="md:col-span-2"
            {...optional}
            {...problem("address")}
          >
            <Input
              value={values.address}
              disabled={disabled}
              maxLength={LIMITS.address}
              autoComplete="off"
              onChange={(event) => set({ address: event.target.value })}
            />
          </FormField>
          <FormField
            label={words.copyright}
            className="md:col-span-2"
            {...optional}
            {...problem("copyright")}
          >
            <Input
              value={values.copyright}
              disabled={disabled}
              maxLength={LIMITS.copyright}
              autoComplete="off"
              onChange={(event) => set({ copyright: event.target.value })}
            />
          </FormField>
        </div>
      </FormSection>
      <FormSection
        id="footer-groups"
        title={words.groups.title}
        description={words.groups.description}
      >
        {values.groups.map((group, index) => {
          const place = index + 1;
          const name = group.heading.trim() || `${words.groups.heading} ${place}`;
          const found = errors.groups?.[group.id] ?? {};
          return (
            <div
              key={group.id}
              data-slot="site-footer-group"
              className="flex min-w-0 flex-col gap-3 rounded-lg border border-line p-3 md:p-4"
            >
              <div className="flex min-w-0 items-start gap-2">
                <FormField
                  label={`${words.groups.heading} ${place}`}
                  className="min-w-0 flex-1"
                  {...(found.heading ? { error: found.heading } : {})}
                >
                  <Input
                    value={group.heading}
                    disabled={disabled}
                    maxLength={LIMITS.heading}
                    autoComplete="off"
                    onChange={(event) => changeGroup(group.id, { heading: event.target.value })}
                  />
                </FormField>
                <div className="flex shrink-0 pt-8">
                  <IconButton
                    aria-label={`${words.groups.moveUp}: ${name}`}
                    disabled={disabled || index === 0}
                    onClick={() => moveGroup(index, -1)}
                  >
                    <Icon icon={ChevronUp} />
                  </IconButton>
                  <IconButton
                    aria-label={`${words.groups.moveDown}: ${name}`}
                    disabled={disabled || index === values.groups.length - 1}
                    onClick={() => moveGroup(index, 1)}
                  >
                    <Icon icon={ChevronDown} />
                  </IconButton>
                  <IconButton
                    aria-label={`${words.groups.remove}: ${name}`}
                    disabled={disabled}
                    onClick={() =>
                      set({ groups: values.groups.filter((one) => one.id !== group.id) })
                    }
                  >
                    <Icon icon={Trash2} />
                  </IconButton>
                </div>
              </div>
              <LinkListField
                title={name}
                links={group.links}
                onChange={(links) => changeGroup(group.id, { links })}
                max={groupLinksMax}
                {...(found.links ? { errors: found.links } : {})}
                disabled={disabled}
                words={words.linkList}
              />
            </div>
          );
        })}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={disabled || groupsFull}
            iconStart={<Icon icon={Plus} size="sm" />}
            onClick={() =>
              set({
                groups: [
                  ...values.groups,
                  { id: globalThis.crypto.randomUUID(), heading: "", links: [] },
                ],
              })
            }
          >
            {words.groups.add}
          </Button>
          <p className="flex items-center gap-3 text-caption text-muted">
            {groupsFull ? <span>{words.groups.full}</span> : null}
            <span>
              {values.groups.length} / {groupsMax}
            </span>
          </p>
        </div>
      </FormSection>
      <FormSection
        id="footer-social"
        title={words.social.title}
        description={words.social.description}
      >
        <div className="grid gap-5 md:grid-cols-2">
          {SOCIAL_NETWORKS.map((network) => {
            const message = errors.social?.[network];
            return (
              <FormField
                key={network}
                label={words.social.networks[network]}
                {...optional}
                {...(message ? { error: message } : {})}
              >
                <Input
                  type="url"
                  value={values.social[network]}
                  disabled={disabled}
                  maxLength={LIMITS.social}
                  inputMode="url"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  onChange={(event) =>
                    set({ social: { ...values.social, [network]: event.target.value } })
                  }
                />
              </FormField>
            );
          })}
        </div>
      </FormSection>
      <FormSection
        id="footer-page-links"
        title={words.pageLinks.title}
        description={words.pageLinks.description}
      >
        <LinkListField
          title={words.pageLinks.title}
          links={values.pageLinks}
          onChange={(pageLinks) => set({ pageLinks })}
          max={pageLinksMax}
          {...(errors.pageLinks ? { errors: errors.pageLinks } : {})}
          disabled={disabled}
          words={words.linkList}
        />
      </FormSection>
    </div>
  );
}

export { SiteFooterFields, SOCIAL_NETWORKS };
export type {
  SiteFooterErrors,
  SiteFooterFieldsProps,
  SiteFooterFieldsWords,
  SiteFooterGroup,
  SiteFooterGroupErrors,
  SiteFooterNetwork,
  SiteFooterTextField,
  SiteFooterValues,
};
