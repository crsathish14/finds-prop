# Ad leads from Google and Meta (ADR-229)

Leads from Google Ads lead forms and Meta Lead Ads reach findsprop by webhook and wait in **Admin → Leads → Lead inbox**. Nothing reaches a builder until the admin presses **Send to builder**. Leads collected before the webhooks are live are typed in by hand (no back-fill).

## Google Ads lead forms

The webhook is `POST /api/webhooks/google-leads`. It answers only to the form's **key**.

1. **Make the key.** In a terminal: `node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"`. Never paste it into a chat, an issue or a commit.
2. **Store it in Vercel** as `GOOGLE_LEADS_WEBHOOK_KEY` (Project → Settings → Environment Variables), for each environment that should receive leads (`dev` for testing, Production when live). Redeploy that environment. Without the key the webhook answers 503 and Google keeps retrying.
3. **In Google Ads**, open each lead form asset → **Lead delivery options** → **Webhook integration**:
   - Webhook URL: `https://findsprop.com/api/webhooks/google-leads` (production), or the dev URL with the bypass below.
   - Key: the same key as step 2.
4. Press **Send test data**. A **Test** lead appears in the Lead inbox (Show: Test). It can never be sent.
5. Link the form to its project on the Ad forms page (PR 7). Until then each lead arrives with no project and the admin picks one before sending.

Google sends `form_id` and `campaign_id` (numbers), not the campaign's name; the inbox shows the campaign id until the admin edits the campaign text.

## Testing on dev.findsprop.com (behind Vercel login)

Google and Meta cannot sign in to Vercel, so dev needs **Protection Bypass for Automation**:

1. Vercel → the project → Settings → **Deployment Protection** → **Protection Bypass for Automation** → **Add secret** (note: "ad lead webhooks"). Copy the secret.
2. Use it only in the webhook URLs, as a query parameter:
   `https://dev.findsprop.com/api/webhooks/google-leads?x-vercel-protection-bypass=<secret>` (and the same for `/api/webhooks/meta-leads`).
3. Vercel's bypass is per project, not per path: anyone holding the secret can open any page of dev. Keep it out of chats and screenshots, and **revoke it** (same screen) when testing is done. Production is not behind Vercel login and needs no bypass.

## Meta Lead Ads

Written with the Meta webhook (PR 6).

## When something goes wrong

- **No leads arrive:** Vercel → Logs, filter `google-leads`. `no webhook key configured` = step 2; `key missing or wrong` = the key in Google Ads differs from Vercel's; 401 from Vercel itself (HTML page) = the bypass is missing or revoked.
- **A lead arrived twice:** it is stored once (the platform's lead id is unique); the second delivery is logged as `repeated`.
- **Rotate the key:** make a new one, set it in Vercel, redeploy, then change it in every Google lead form. Leads sent with the old key in between are refused (Google shows them as failed; download them from Google Ads and type them in).
