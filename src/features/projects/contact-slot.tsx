import { InlinePhoneSignIn } from "@/features/auth";
import { accountPhone } from "./enquiry-slot";
import { ProjectContactRow } from "./contact-row";
import { ProjectContactGate, ProjectMobileBarGate } from "./project-contact-gate.client";
import { ProjectMobileBar, ProjectMobileEnquire } from "./project-mobile-bar";
import type { ContactLinks } from "./view";

type ContactProps = {
  contact: ContactLinks;
  /** The site key of the human check the number step uses (read by the page from the public environment). */
  siteKey: string | undefined;
};

/**
 * What a guest is given in place of Call, WhatsApp and Brochure: the same buttons, each opening the phone sign-in in a
 * modal, and no number and no brochure address. It is also what stands in while the check of who is looking runs, so
 * nothing moves when the real links arrive.
 */
export function ProjectContactFallback({
  contact,
  brochureSource,
  siteKey,
}: ContactProps & { brochureSource: string | null }) {
  return (
    <ProjectContactGate
      hasCall={contact.call !== null}
      hasWhatsapp={contact.whatsapp !== null}
      hasBrochure={brochureSource !== null}
    >
      <InlinePhoneSignIn siteKey={siteKey} />
    </ProjectContactGate>
  );
}

/** The phone's bar for a guest: see `ProjectContactFallback`. */
export function ProjectMobileBarFallback({ contact, siteKey }: ContactProps) {
  return (
    <ProjectMobileBarGate
      hasCall={contact.call !== null}
      hasWhatsapp={contact.whatsapp !== null}
      signIn={<InlinePhoneSignIn siteKey={siteKey} />}
    >
      <ProjectMobileEnquire />
    </ProjectMobileBarGate>
  );
}

/**
 * Call, WhatsApp and Brochure under a project's photos. Who is looking decides what they are, so it is read here, in
 * its own piece behind a Suspense boundary (the details are not held back by it). A visitor signed in with a phone
 * gets the real links. Anyone else gets buttons that open the phone sign-in in a modal and nothing else: the number
 * and the brochure address are not in the page they are given, so they cannot be read from its source.
 */
export async function ProjectContactSlot({
  slug,
  ...props
}: ContactProps & { brochureSource: string | null; slug?: string }) {
  const digits = await accountPhone();
  if (digits !== null) {
    return (
      <ProjectContactRow
        contact={props.contact}
        brochureSource={props.brochureSource}
        slug={slug}
      />
    );
  }
  return <ProjectContactFallback {...props} />;
}

/** The phone's bar under a project's details: the same rule as `ProjectContactSlot`. */
export async function ProjectMobileBarSlot({ slug, ...props }: ContactProps & { slug?: string }) {
  const digits = await accountPhone();
  if (digits !== null) return <ProjectMobileBar contact={props.contact} slug={slug} />;
  return <ProjectMobileBarFallback {...props} />;
}
