# Microsoft Clarity (session recordings and heat maps)

Owner decision, 15 Dec 2026: Clarity runs on the public pages in consent mode. The code is `src/features/analytics/clarity.client.tsx`, rendered by the public layouts `(public)` and `(chat)`. The variable is `NEXT_PUBLIC_CLARITY_PROJECT_ID` (`environment-variables.md`). It is unset everywhere until the owner sets it on dev, so until then nothing changes for anyone.

Not in this change, and still owner decisions: the ADR, the privacy and cookie wording, the banner words, the `data-clarity-mask` attributes, and production.

## What the tag does

| Visitor's answer to the cookie question | What Clarity receives                                             | What Clarity may store and record                                           |
| --------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------- |
| No answer yet                           | Nothing (no consent call)                                         | Set by Clarity's own Cookies setting (owner step 2); not yet checked on dev |
| Accept                                  | `consentv2`: `ad_Storage` `denied`, `analytics_Storage` `granted` | Clarity may set its cookies and record sessions, as its consent mode allows |
| Reject                                  | `consentv2`: `ad_Storage` `denied`, `analytics_Storage` `denied`  | As with no answer                                                           |

- The tag loads on every public page for every visitor (`afterInteractive`), from Clarity's standard snippet with the project id. It is not waiting for the cookie banner.
- The answer is sent when it is given, and again on every page load while it stands, so a new page load is covered.
- Advertising is always `denied`, as it is for Google Analytics (ADR-230).
- The answer is the one the cookie banner records (`findsprop:analytics-consent:v1`, `src/features/analytics/consent.ts`).
- The project id is read only from `NEXT_PUBLIC_CLARITY_PROJECT_ID`, never written in the code. A value that is not 8 to 16 lowercase letters or digits is ignored: nothing renders, nothing is sent, and the build still works.
- Not on sign-in, the dashboard, posting, the builder portal, the admin pages, CRM or lead pages: those layouts do not render it.

## Owner steps

1. **Dev, Vercel:** set `NEXT_PUBLIC_CLARITY_PROJECT_ID` to the project id (Clarity, Settings, Overview) for the environment that builds `develop`, and redeploy. The value is read at build time, so a change needs a new deployment. Do not set it on production.
2. **Clarity, consent mode:** in Settings, Setup, under Advanced settings, turn the **Cookies** setting off. Clarity's consent-mode steps say so: with it off, Clarity sets no cookies until a consent call is passed. The docs name the setting but do not show its screen, so check the exact label on the screen.
3. **Clarity, masking:** set masking to **Strict**. Check the exact option on the screen (Settings). Strict masking hides text in recordings. The enquiry and phone fields are not marked with `data-clarity-mask` in this change, so the owner decides on those before production.
4. **Dev test** (after step 1 is live):
   - Open a public page in a private window. The console shows no `Content Security Policy` errors. An error naming a Clarity host means the host is not yet allowed (see below).
   - In the network list, the request to `https://www.clarity.ms/tag/` loads.
   - Dev has no cookie banner: it is shown only where the Google Analytics id is set (ADR-230, production). To set the answer on dev, run in the console `localStorage.setItem('findsprop:analytics-consent:v1', 'accepted')` (or `'rejected'`), then reload. To clear it, run `localStorage.removeItem('findsprop:analytics-consent:v1')` and reload.
   - After Accept, Clarity's cookies appear in the browser's cookie list. After Reject, they do not.
5. **Production:** not part of this change. Turn it on only after the owner has approved the wording, the privacy paragraph and the ADR, and the dev test passed.

## Unconfirmed: the CSP hosts and the install snippet

`src/server/csp.ts` allows `https://www.clarity.ms`, `https://*.clarity.ms` and `https://c.bing.com` in `script-src`, `connect-src` and `img-src`, and only when the project id is set. Clarity's setup documentation names only `https://www.clarity.ms/collect`. The other two hosts are not named in the pages we could read; they are a best guess and are unconfirmed. If the console shows a policy violation for a Clarity host, the fix is a change to `csp.ts` with its test: a class C2 change that needs the owner's approval.

The install snippet in `src/features/analytics/clarity.client.tsx` is Clarity's standard snippet, written from memory: the setup page showed it only as a picture, so its exact text could not be checked. On dev, confirm that `https://www.clarity.ms/tag/` loads and that `window.clarity` becomes a function (owner step 4).

## Open items for the owner (not in this change)

- The cookie banner's words name Google Analytics only (`analytics.banner` in `en.json`). The same answer now also governs Clarity, so the words need the owner's approval.
- The privacy policy and the cookie table do not name Clarity yet.
- No `data-clarity-mask` attributes: enquiry and phone fields are not masked in recordings.
- An ADR for Clarity (consent mode, masking, retention) is still to be written.

## If it does not work

- Nothing loads: check that the variable is set on the environment and that a new deployment was made after setting it. A value in the wrong shape is ignored without any message, so check the id against Clarity, Settings, Overview.
- A `Content Security Policy` error in the console: see the section above.
- The tag loads but the answer seems ignored: after the tag loads, `window.clarity` is a function. Clarity's queue holds any call made before it loaded.
