# ADR-230 · Google Analytics 4, loaded directly, only after the visitor accepts

- Status: Accepted. Owner in chat, 2 Dec 2026: chose "GA4 loaded directly now, Tag Manager later when ads start", with the recommended answers (cookie banner, findsprop.com only, page views first); measurement id `G-7RV7PQ211H`.
- Date: 2026-12-02
- Amended by: ADR-243 (the Meta Pixel behind the same banner: one Accept covers both, consent key v2, Meta hosts in the policy, new words).
- Related: ADR-033 and ADR-129 (content security policy), ADR-053 (legal pages: no analytics, so no banner was built), ADR-151 (legal text the admin edits), ADR-130 (error tracking)
- Class: C1. No database change; a public setting, the policy, a client component in the public layouts and the cookies page.

## Context

The owner wants traffic reports: where visitors come from (search, social, which ad by its `utm_` link), which pages they read. They created a GA4 property and a Tag Manager container. Tag Manager lets anyone with publish rights in Google's console put any script on the site without review, and the strict policy would have to be opened to it; today only analytics is needed. GA4 sets cookies that are not needed for the site to work, so, under India's DPDP Act, the visitor is asked first. ADR-053 built no banner because there was no optional cookie; this changes that.

## Decision

1. **GA4's own tag (`gtag.js`), not Tag Manager.** The container (`GTM-5SVQQZSR`) stays unused until ad tags are needed; switching then is a new decision.
2. **`NEXT_PUBLIC_GA_MEASUREMENT_ID`**, optional, must look like `G-` and 4 to 16 capitals or digits. **Set on Vercel Production only**: dev, preview and local load nothing and show no banner, so test visits do not count and CI pictures are unchanged.
3. **Public pages only**: the `(public)` and `(chat)` layouts. Not sign-in, the dashboard, posting, the builder portal or admin.
4. **Nothing before consent** (Consent Mode "basic"): a bottom banner asks on the first visit; the script is loaded only after **Accept**. **Reject**, or no answer, loads nothing. The choice is kept in localStorage (`findsprop:analytics-consent:v1`; a new version asks again). The cookies page shows the choice with **Turn on / Turn off** (turning off reloads the page).
5. **No ad features and no personal data**: `allow_google_signals` and `allow_ad_personalization_signals` are false, ad consent types are denied, and nothing is pushed to the data layer. Page addresses carry only ids and filters (the chat link carries ids only, ADR-180), never names, phones, emails or chat text.
6. **Policy**: when the id is set, `script-src` adds `https://*.googletagmanager.com`; `connect-src` and `img-src` add `https://*.google-analytics.com`, `https://*.analytics.google.com` and `https://*.googletagmanager.com` (Google's CSP guide). Without the id the policy is unchanged.
7. **Page views of client-side navigation** come from GA4's enhanced measurement ("page changes based on browser history events"), switched on in the data stream by the owner; the code does not watch the router.
8. **Words**: banner and choice lines in `en.json` (`analytics.*`); two rows in the cookie table (`content/cookies.ts`). The privacy policy paragraph is the owner's to add in the admin's legal editor (ADR-151). Words approved by the owner in chat on 2 Dec 2026 ("Approve as written"), including the privacy paragraph.

## Consequences

- Visitors who block Google or press Reject are not counted; leads, enquiries and sign-ups are counted from the database, not from GA4.
- Key events (enquiry sent, site visit, AI search, sign-up) are a later change.
- Ad platform tags (Google Ads, Meta Pixel) are not covered; they would bring Tag Manager or more hosts in the policy, and ad consent in the banner.
