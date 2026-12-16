# Daily match emails (ADR-250)

A signed-in customer who let the assistant remember what they look for (ADR-249) can ask, in the chat, for a daily email of new homes and projects that match. A job in the database calls the site once a day at 02:00 UTC (07:30 in India). The site sends one email to each customer who opted in and has something new, at most 6 listings, and nothing when nothing is new. Every email has a one-click stop link.

## Turn it on (once per environment, the owner)

The owner approved the words on 14 Dec 2026. Turn it on only once the privacy policy mentions the emails.

1. Apply the migrations `20261214120000_match_emails.sql` and `20261214130000_match_emails_no_email_once.sql` (dev is automatic; production by the release, `prod-database-deploy.md`).
2. Set the switches in Vercel: `FLAG_AI_MATCH_EMAILS=1`, together with `FLAG_AI_BUYER_MEMORY=1` and `FLAG_CUSTOMER_EMAIL=1`. The emails need `RESEND_API_KEY`, `MAIL_FROM` and a verified sending domain in Resend; the stop link needs `RATE_LIMIT_HMAC_SECRET` (already set where rate limits work). Redeploy.
3. In the project's **SQL Editor**, the address the job calls, if it is not set yet (the media sweep and the CRM retries use the same setting), with no trailing slash:

   ```sql
   insert into public.app_config (key, value)
   values ('app.public_url', 'https://YOUR-SITE-ADDRESS')
   on conflict (key) do update set value = excluded.value;
   ```

4. The token (pick your own, at least 32 random characters; do not paste it anywhere else):

   ```sql
   insert into public.internal_cron_tokens (name, token)
   values ('match_emails', 'YOUR-RANDOM-TOKEN-OF-AT-LEAST-32-CHARACTERS')
   on conflict (name) do update set token = excluded.token;
   ```

5. Start the daily job: `select public.arm_match_emails();`. It says `match_emails.not_configured` if step 3 or 4 is missing.

## Check it

- The job: `select jobname, schedule, active from cron.job where jobname = 'match-emails';`.
- Its runs: `select status, return_message, start_time from cron.job_run_details where jobid = (select jobid from cron.job where jobname = 'match-emails') order by start_time desc limit 5;`.
- The site's log line `match emails done` gives the counts: buyers, sent, nothing new, no place (no area or city remembered), failed. `match emails off: nothing sent` means a switch is off. `match emails refused: token missing or wrong` means the token in the table is not the one the job sent: arm again.
- How many have it on: `select count(*) from public.customer_search_needs where email_matches;`.

## Turn it off

- Quickly: set `FLAG_AI_MATCH_EMAILS=0` and redeploy. The chat stops offering it and the job sends nothing; the customers' choices are kept.
- Fully: also `select public.disarm_match_emails();`.
- The stop links in emails already sent keep working either way.

## Rules

- A customer's emails are turned on only by their own press in the chat, and only with the memory consent and a confirmed email. Forgetting the memory (`forget_me`) or the stop link turns them off.
- Nothing is sent to an address on a non-production environment unless it is on `MAIL_DEV_ALLOWLIST`.
- The logs never hold an email address, a need or a token.
