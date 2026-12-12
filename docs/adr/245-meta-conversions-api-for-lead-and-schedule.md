# ADR-245 · Meta's Conversions API for Lead and Schedule

- Status: Accepted. Owner in chat, 12 Dec 2026 (with ADR-243 and ADR-244): the Conversions API follows for Lead and Schedule with the same event id; track every visitor who accepts; advanced matching off. Privacy wording approved by the owner on 12 Dec 2026 ("Approve paragraph"), quoted under Consequences.
- Date: 2026-12-12
- Amends: ADR-244 (Meta Pixel standard events), its point 4 ("Nothing is built on the server here") and its last consequence.
- Related: ADR-243 (the Pixel behind the same consent), ADR-229 (the Graph adapter for ad leads), ADR-130 (error tracking), ADR-188 (mail after the answer)
- Class: C1. No database change, no new visitor-facing words in code; a server adapter, two optional server settings, one optional field on three forms.

## Context

The browser Pixel misses events when Meta's script is blocked or the page closes right after a send. Meta's Conversions API takes the same event from our server. Meta counts the two copies once when the server's `event_id` and `event_name` equal the browser's `eventID` and event name, received within 48 hours. ADR-244 already gives `Lead` and `Schedule` the form's one-time key as `eventID`, and the server actions receive that key.

## Decision

1. **Server adapter** `src/server/meta-capi/` (R-BE-09): `POST https://graph.facebook.com/v27.0/{pixel id}/events` with `{ data: [event] }`. The version is the one the ad-leads reader pins (Meta's changelog, checked 12 Dec 2026: v27.0 is still the newest). The token is sent in the `Authorization` header, never in the address or the body. There is no `appsecret_proof`, because this token belongs to the Pixel's system user, not the ad-leads app. Timeout 3 s.
2. **Settings**: `META_CAPI_ACCESS_TOKEN` (server secret, Vercel Production only) and optional `META_CAPI_TEST_EVENT_CODE` (sent as `test_event_code` while set, for Events Manager, Test events). The Pixel id is `NEXT_PUBLIC_META_PIXEL_ID`. If the token or the id is missing, nothing happens.
3. **The event**: `event_name` (`Lead` or `Schedule`), `event_time` (seconds), `event_id` (the form's key, unchanged), `action_source: "website"`, `event_source_url` (the Referer's origin and path on our own site, never its query or hash; otherwise the site's home address), and `custom_data` as the browser sends it (`content_type`, and `content_ids` where the browser has an id: the home's short id or the project's slug; the chat's card has none).
4. **No personal data.** `user_data` holds only `client_user_agent`, `client_ip_address` (a real address; never the local stand-in) and the Pixel's own `_fbp` and `_fbc` cookies when they are well formed. Advanced matching stays off: no email, phone, name or any other identifier, hashed or not. Chat text is never sent. The type is closed, so adding a key is a change a reviewer sees. Without a user agent, Meta refuses a website event, so none is sent.
5. **Consent on the server.** The cookie answer lives in the browser (`consent.ts`). Each form sends it as `adsConsent` with the request: `true` only after Accept (`adsConsentGiven()`). The server sends only on `true`. A Reject, no answer, a missing flag or any other value sends nothing and reads nothing. An `_fbp` cookie alone is never consent, because it can outlive a later Reject.
6. **Where**: after the write succeeds in `sendEnquiry` (Lead, property), `submitProjectLead` (Lead or Schedule, project) and `confirmChatProposal` (Lead for a home or a project, Schedule for a visit, keyed by the card's key like the browser). The chat calls the inner actions without the flag, so they send nothing and nothing is sent twice. An idempotent replay does not run the handler, so it sends nothing again.
7. **Never in the way.** The consent check and the request read run in the action. The call to Meta runs in `after()`, once the visitor has their answer. A Meta failure (refused, timeout, unreachable) is logged as "meta capi send failed" with the reason and is reported to the error tracker with route `<action>:meta-capi`. This happens inside the adapter, because `defineAction` has already returned by then. The visitor never sees it.

## Consequences

- Events matched on IP and user agent alone have lower match quality than with advanced matching. This was the owner's choice.
- When the browser and the server both send, Meta keeps one, and prefers the browser's copy if both arrive within minutes.
- Privacy paragraph (pasted by the owner in the admin legal editor, not in code): its sentence "your browser sends Meta" stays as it is, and these sentences are added after it, approved by the owner on 12 Dec 2026: "When you send an enquiry or book a site visit, our server also tells Meta about it, so it is counted once even if your browser blocks Meta. It sends what the enquiry or visit was about (the home or project), your device's IP address and browser type, and Meta's own cookie ids. It never sends your name, phone number, email address or message. This happens only if you pressed Accept." The cookie row (PR #578) already names enquiries and visit bookings, so it does not change.
- A second card for the same chat proposal (a new key, same lead) can send a second Lead from the browser and the server. This was already true of the browser alone.
- `ViewContent`, `Search` and `Contact` stay browser-only.
