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
5. Link the form to its project: **Admin → Leads → Ad forms → Link a form** (platform Google, the form ID, the project). Until then each lead arrives with no project and the admin picks one before sending.

Google sends `form_id` and `campaign_id` (numbers), not the campaign's name; the inbox shows the campaign id until the admin edits the campaign text.

## Testing on dev.findsprop.com (behind Vercel login)

Google and Meta cannot sign in to Vercel, so dev needs **Protection Bypass for Automation**:

1. Vercel → the project → Settings → **Deployment Protection** → **Protection Bypass for Automation** → **Add secret** (note: "ad lead webhooks"). Copy the secret.
2. Use it only in the webhook URLs, as a query parameter:
   `https://dev.findsprop.com/api/webhooks/google-leads?x-vercel-protection-bypass=<secret>` (and the same for `/api/webhooks/meta-leads`).
3. Vercel's bypass is per project, not per path: anyone holding the secret can open any page of dev. Keep it out of chats and screenshots, and **revoke it** (same screen) when testing is done. Production is not behind Vercel login and needs no bypass.

## Meta Lead Ads

The webhook is `/api/webhooks/meta-leads`: GET is Meta's one-time check, POST carries signed notices that hold only the lead's id; the server then reads the lead from the Graph API (version pinned in `src/server/meta-leads/types.ts`).

Meta's side takes 1–4 weeks (business verification and App Review). In order:

1. **Business Manager** owns the Facebook Page that runs the ads; start **business verification** now.
2. **Developer app** (type Business) with the **Lead Ads** use case. Copy the **App secret** (App settings → Basic) into Vercel as `META_APP_SECRET`.
3. **Verify token:** make one like the Google key (step 1 above) and store it as `META_LEADS_VERIFY_TOKEN`.
4. **System user** in Business Manager (Users → System users), give it the Page and the ad account, and generate a token with `leads_retrieval`, `pages_show_list`, `pages_read_engagement`, `pages_manage_metadata`, `pages_manage_ads`, `ads_management`. Store it as `META_LEADS_ACCESS_TOKEN`. Redeploy.
5. **Webhooks** in the app dashboard → Page → subscribe to `leadgen`, callback URL `https://findsprop.com/api/webhooks/meta-leads` (or the dev URL with the bypass), verify token from step 3. Meta calls GET once; a 403 means the token differs.
6. **Link each Meta lead form** on **Admin → Leads → Ad forms** (platform Meta, the form ID from Ads Manager, the project).
7. **Subscribe the Page** to the app (the Lead Ads use case does this, or `POST /{page-id}/subscribed_apps` with `subscribed_fields=leadgen`), and allow the app in the Page's **Leads Access Manager**.
8. **Test** with Meta's Lead Ads Testing Tool. A test lead has no ad, so it arrives as **Test** and can never be sent. The dashboard's "Test" button sends a made-up lead id that Meta then cannot read; the webhook answers 503 and logs `meta lead not stored` until Meta gives up. Ignore it and use the Lead Ads Testing Tool instead.
9. **App Review** for the permissions above: a screencast of a test lead going from the form into the Lead inbox, the privacy policy URL and a data-deletion URL. The app must be **Live** to read real leads.

Meta has no test flag on a lead: a lead with no ad that Meta does not call organic is stored as Test. The campaign name is stored when Meta gives it.

## When something goes wrong

- **No leads arrive:** Vercel → Logs, filter `google-leads` or `meta-leads`. Meta: `signature missing or wrong` = `META_APP_SECRET` is not this app's secret; `not stored` with `failure: auth` = the system user's token expired or lost a permission (Meta keeps retrying for a while, so fix the token and the leads come in). Google: `no webhook key configured` = step 2; `key missing or wrong` = the key in Google Ads differs from Vercel's; 401 from Vercel itself (HTML page) = the bypass is missing or revoked.
- **A lead arrived twice:** it is stored once (the platform's lead id is unique); the second delivery is logged as `repeated`.
- **Rotate the key:** make a new one, set it in Vercel, redeploy, then change it in every Google lead form. Leads sent with the old key in between are refused (Google shows them as failed; download them from Google Ads and type them in).
