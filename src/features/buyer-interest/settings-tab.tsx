import { getSessionView } from "@/server/auth/get-session-view";
import { BuilderContactSwitch } from "./builder-contact-switch.client";
import { getBuilderContact } from "./queries";

/**
 * The dashboard's Settings tab (ADR-226, owner 30 Nov 2026: a new tab "Settings"), shown only while
 * `FLAG_BUYER_INTEREST` is on: the customer's own "Let builders and agents contact me", read as them.
 */
export async function SettingsTab() {
  const session = await getSessionView();
  if (session === null) return null;
  const on = await getBuilderContact(session.userId);
  return <BuilderContactSwitch initial={on === true} />;
}
