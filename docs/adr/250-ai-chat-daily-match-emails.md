# ADR-250 · Daily match emails, with the customer's opt-in

- Status: Accepted. Owner decision of 29 Nov 2026 (daily match emails, only with the customer's opt-in), planned as step 5b of `AI_FIRST_TIME_BUYER_PLAN.md` and built under the standing approval of 14 Nov 2026. Amended 14 Dec 2026: the owner approved every word as drafted and asked for the line about adding an email to show only once ever ("approved, show it only once ever").
- Date: 2026-12-14
- Amends: ADR-249 (`customer_search_needs` gains two times; the signed chat state gains `askedEmails`), ADR-206 (the signed chat state)
- Related: ADR-116 (the cron pattern: `internal_cron_tokens`, `app.public_url`, arm and disarm), ADR-215 (the guest search), ADR-186 (the mail adapter)
- Class: C2 (a migration, personal data, a service-role module, consent wording), pre-approved. Behind `FLAG_AI_MATCH_EMAILS`, off by default.

## Context

Step 5a (ADR-249) remembers a signed-in buyer's needs, with consent. The owner wants a buyer who agreed to hear of new homes that match without coming back to look: one email a day at most, only when something new matches, and only if the buyer asked for it.

## Decision

1. **The opt-in, in the chat, with the existing parts.**
   - Who: a signed-in customer who agreed to the memory (ADR-249), whose emails are off, and who has not said "No, thanks" in the last 90 days.
   - When: after an answer in which a search ran, once per chat (the signed state records `askedEmails`), never on the same answer as the memory question, an offer or a forget.
   - How: the fixed notice line `ai.matchEmails.ask` with the reply buttons `ai.replies.emailMatchesYes` and `ai.replies.emailMatchesNo`, in place of the other buttons. With no verified email, the line `ai.matchEmails.noEmail` shows instead, with no buttons, and only once ever per customer (amended 14 Dec 2026, decision 6).
   - A press sends `emails: "yes" | "no"` with the message. The server records it before the model runs, through the customer's own session and `buyer_match_emails_answer(on)`; the model never turns the emails on, and its prompt says so. The function answers `on`, `off`, `no_email` (no confirmed email on the account) or `not_remembered` (no memory consent), and is audited (`consent.match_emails`). `email_matches` stays a column no client can write.
2. **The job's read path** (migration `20261214120000_match_emails.sql`). Service role only:
   - `match_email_recipients(after, limit)`: for each opted-in customer with consent and a confirmed email, the needs used as filters, the email, the listings to leave out (skipped and liked) and `since` (the later of a day ago and the last email). Paged by customer id, at most 500 a page.
   - `match_emails_sent(user)`: keeps the time of the last email.
   - `match_emails_stop(user)`: turns the emails off and keeps the day (as a "No, thanks"), audited (`consent.match_emails_stop`).
   - `arm_match_emails()` and `disarm_match_emails()`: the pg_cron job `match-emails`, daily at 02:00 UTC (07:30 in India), calling `POST /api/internal/match-emails` with the token `match_emails` from `internal_cron_tokens` (the ADR-116 pattern).
3. **The nightly job** (`features/ai-chat/match-emails`, on the service-role allow-list). The route checks the token first (a plain 401 otherwise), then does nothing while the switch is off. For each customer, up to 1,000 a run, four at a time:
   - the homes come from the guest search (`readHomes` with `guest`, newest first) for each remembered area (or the city), with the remembered kinds, bedrooms, budget and buy or rent; the projects from the same project search the chat uses, with the remembered status;
   - only those listed since `since` (homes by their publish time, projects by their approval time), not skipped or liked, newest first, at most 6;
   - one plain-text email through the mail adapter only when at least one matched, with a link to each, a link to the assistant and a one-click stop link (also sent as `List-Unsubscribe` with `List-Unsubscribe-Post`, RFC 8058);
   - logs hold counts only (buyers, sent, nothing new, no place, failed), never an address or a need.
4. **The stop link.** `GET /api/match-emails/stop?token=…` (and `POST`, for the mail app's own Unsubscribe). The token is the customer id with an HMAC-SHA256 under its own label, signed with `RATE_LIMIT_HMAC_SECRET`, so no new secret. It needs no session and works whatever the switches say. A good link turns the emails off and sends the browser to `/match-emails/stopped`; a bad one to `/match-emails/not-stopped`. Both pages are built from existing components and are not indexed.
5. **The switch.** `matchEmailsEnabled()` needs `FLAG_AI_MATCH_EMAILS`, `FLAG_AI_BUYER_MEMORY` and `FLAG_CUSTOMER_EMAIL`. With it off, the chat never offers the emails and the job sends nothing.
6. **The no-email line, once ever** (amended 14 Dec 2026, migration `20261214130000_match_emails_no_email_once.sql`). The row keeps `match_emails_no_email_shown_at`. Before showing the line, the chat calls `buyer_match_emails_no_email_shown()` (signed-in customers, on `auth.uid()`, only with the memory consent). It answers true the first time and keeps the time, and false after, so two chats open at once cannot both show it. A memory row that already says it was shown skips the call. Like the rest of the row, the time goes with "No" to the memory or with forget it; a buyer who forgets and later agrees again may see the line once more. Not audited: it records no choice.

## Consequences

- A new entry on the service-role allow-list (`security.md` §4.3), and the module on the lint list.
- The words (the line, the buttons, the no-email line, the email and the two pages) were approved by the owner on 14 Dec 2026, exactly as drafted.
- The longest system prompt grows to 24,767 characters (ceiling 25,300; no raise). The tool list is unchanged: no new tools. Prompt version `2026-12-14.1`.
- No new server action: the press rides on the chat request, as the memory press does.
- Projects have no publish time; the approval time stands in for "listed".
- The no-email line shows once ever per customer (decision 6). The yes/no offer for a customer with an email is unchanged: once per chat, and 90 days after a "No, thanks".
- Before turning it on: the production migrations (`20261214120000_match_emails.sql`, then `20261214130000_match_emails_no_email_once.sql`), the token and `select public.arm_match_emails();`, the three flags, a verified Resend domain and a privacy policy paragraph on the emails. See `docs/runbooks/ai-match-emails.md`.
