import type { MetaContactTarget } from "./events";

/** The marks a real Call or WhatsApp link carries, read by the Pixel's click watcher (ADR-244). */
export const CONTACT_METHOD_ATTRIBUTE = "data-meta-contact";
export const CONTACT_TYPE_ATTRIBUTE = "data-meta-type";
export const CONTACT_ID_ATTRIBUTE = "data-meta-id";

export const CONTACT_METHODS = ["call", "whatsapp"] as const;
export const CONTACT_TARGETS = [
  "property",
  "project",
  "agent",
  "builder",
] as const satisfies readonly MetaContactTarget[];

/**
 * What to spread on a real Call or WhatsApp link so pressing it counts as a Meta `Contact`. Server components can use
 * it (it is plain data); the watcher, mounted only once the visitor accepted, does the rest. The id is a project's
 * slug, never a phone number.
 */
export function metaContactAttributes(
  method: (typeof CONTACT_METHODS)[number],
  type: MetaContactTarget,
  id?: string,
): Record<string, string> {
  return {
    [CONTACT_METHOD_ATTRIBUTE]: method,
    [CONTACT_TYPE_ATTRIBUTE]: type,
    ...(id ? { [CONTACT_ID_ATTRIBUTE]: id } : {}),
  };
}
