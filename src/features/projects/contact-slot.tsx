import { accountPhone } from "./enquiry-slot";
import { ProjectContactRow } from "./contact-row";
import { ProjectContactGate, ProjectMobileBarGate } from "./project-contact-gate.client";
import { ProjectMobileBar, ProjectMobileEnquire } from "./project-mobile-bar";
import type { ContactLinks } from "./view";

/**
 * Call, WhatsApp and Brochure under a project's photos. Who is looking decides what they are, so it is read here, in
 * its own piece behind a Suspense boundary (the details are not held back by it). A visitor signed in with a phone
 * gets the real links. Anyone else gets buttons that open the phone sign-in in a modal and nothing else: the number
 * and the brochure address are not in the page they are given, so they cannot be read from its source.
 */
export async function ProjectContactSlot({
  contact,
  brochureSource,
  siteKey,
}: {
  contact: ContactLinks;
  brochureSource: string | null;
  siteKey: string | undefined;
}) {
  const digits = await accountPhone();
  if (digits !== null)
    return <ProjectContactRow contact={contact} brochureSource={brochureSource} />;
  return (
    <ProjectContactGate
      hasCall={contact.call !== null}
      hasWhatsapp={contact.whatsapp !== null}
      hasBrochure={brochureSource !== null}
      siteKey={siteKey}
    />
  );
}

/** The phone's bar under a project's details: the same rule as `ProjectContactSlot`. */
export async function ProjectMobileBarSlot({
  contact,
  siteKey,
}: {
  contact: ContactLinks;
  siteKey: string | undefined;
}) {
  const digits = await accountPhone();
  if (digits !== null) return <ProjectMobileBar contact={contact} />;
  return (
    <ProjectMobileBarGate
      hasCall={contact.call !== null}
      hasWhatsapp={contact.whatsapp !== null}
      siteKey={siteKey}
    >
      <ProjectMobileEnquire />
    </ProjectMobileBarGate>
  );
}
