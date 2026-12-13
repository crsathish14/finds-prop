# ADR-243 · The Meta Pixel, behind the same cookie question as Google Analytics

- Status: Accepted. Owner in chat, 12 Dec 2026: one Accept button covers analytics and Meta ads; count every visitor who accepts (not only those who came from Meta); advanced matching off; later events carry price and city. Pixel id `29733642186261131` from marketing.
- Date: 2026-12-12
- Amended by: ADR-244 (the standard events: ViewContent, Search, Contact, Lead and Schedule, with price and city; Lead and Schedule carry the form's idempotency key as the event id).
- Amends: ADR-230 (Google Analytics with consent): points 4, 6 and 8, and its last consequence ("ad platform tags are not covered").
- Related: ADR-033 and ADR-129 (content security policy), ADR-151 and ADR-240 (legal text the admin edits)
- Class: C1. No database change; a public setting, the policy, a client component in the public layouts, the banner words and the cookie table.

## Context

Marketing wants Meta ads that reach people who visited findsprop (retargeting) and people like them (lookalike audiences). That needs the Meta Pixel on the site. Marketing's snippet pasted as it is would be blocked by the content security policy, would count only the first page of a visit (the site changes pages without reloading), and would run before the visitor agreed. Advertising cookies are not needed for the site to work, so, as for Google Analytics, the visitor is asked first (DPDP Act).

## Decision

1. **`NEXT_PUBLIC_META_PIXEL_ID`**, optional, digits only (6 to 20). **Set on Vercel Production only.** Unset (dev, preview, local, CI): no Meta script, no Meta host in the policy, no change to CI pictures.
2. **Same places as GA4**: the `(public)` and `(chat)` layouts. Not sign-in, the dashboard, posting, the builder portal or admin. The banner shows when either id is set.
3. **One question, one answer** (amends ADR-230 point 4): the banner's Accept turns on Google Analytics and the Meta Pixel together; Reject, or no answer, loads neither. The cookies page's Turn on / Turn off covers both. The stored choice moves to `findsprop:analytics-consent:v2`: an Accept given under the v1 words (Google only) no longer counts and the banner asks again. A v1 Reject is kept, as a visitor who refused analytics has not agreed to more.
4. **Loader**: Meta's standard `fbq` queue as a `next/script` inline script (`afterInteractive`), with `fbevents.js` loaded by `next/script` from `https://connect.facebook.net/en_US/fbevents.js`. No `<noscript>` picture (it would count visitors without asking).
5. **Advanced matching off**: `fbq('set','autoConfig',false,ID)` before `fbq('init',ID)`, so the Pixel reads no buttons, forms or page details by itself; `init` is given no user data. Nothing about the visitor (name, phone, email, chat text) is ever passed to `fbq`. "Automatic advanced matching" stays off in Events Manager too.
6. **Page views**: the setup script counts the page the Pixel loads on; a small client watcher counts each later change of address (path or query) once. Meta's own history watching is off (`fbq.disablePushState = true`) so nothing is counted twice. The last counted address is kept for the visit, so a change between the `(public)` and `(chat)` layouts still counts.
7. **Policy** (amends ADR-230 point 6): when the Pixel id is set, `script-src` adds `https://connect.facebook.net`; `img-src` and `connect-src` add `https://www.facebook.com` (where `/tr` reports go, as a picture or a beacon). Exact hosts, no wildcard. Without the id the policy is unchanged.
8. **Words** (amends ADR-230 point 8): the banner and the cookies page choice say analytics **and advertising** cookies, and that Meta receives visits to show our ads on Facebook and Instagram. The cookie table gains a "Meta Pixel (`_fbp`, `_fbc`)" row, kind Advertising, up to 3 months. The privacy policy paragraph is the owner's to paste in the admin's legal editor (ADR-151); where the admin already published a cookies text, that text needs the same row.

## Consequences

- Visitors who block Meta or press Reject are not in the ad audiences.
- Standard events (ViewContent, Search, Contact, Lead, Schedule, with price and city) and the Conversions API are later changes, each with its own decision.
- If the Pixel needs another host later (Meta changes its script), the browser console shows the refused address; it is added here as a new decision, never as a wildcard.
- Housing ads may fall under Meta's special ad category, which limits audience targeting; that is marketing's check and does not change the code.
