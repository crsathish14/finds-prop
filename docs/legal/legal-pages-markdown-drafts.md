# Privacy Policy, Terms of Use and Refund policy: plain-language drafts to paste

**OWNER APPROVAL NEEDED. DRAFT, NOT REVIEWED BY A LAWYER. NOT PUBLISHED.** Written by an AI agent on 7 Dec 2026 (plan `LEGAL_MARKDOWN_PLAN.md`, piece 4; ADR-240) from how the code behaves today. **Nothing here is on the site.** The live pages read their text from the `legal_privacy`, `legal_terms` and `legal_refund` rows of `site_settings` (super admin only, ADR-151) and fall back to the placeholder text in `src/features/legal/content/`. The legal wording is the owner's, and the legal reviewer's, to approve.

## How to use this file

1. Read the facts below and correct anything that is wrong. Every `[square bracket]` in a text is something only the owner knows (a name, an address, a period, a rule): fill it in or delete the line.
2. Ask the legal reviewer to read the three texts.
3. In the admin, open Privacy (`/admin/privacy`), Terms (`/admin/terms`) or Refund policy (`/admin/refund`), paste the text from the matching block below into the box, check the preview, press Save draft, then Publish.
4. Publish the Refund policy before the footer link to it goes to production: until then the page shows the placeholder with its draft notice.

Each block is written in the format the paste box reads, and a test (`src/features/legal/__tests__/markdown-drafts.test.ts`) checks that all three blocks read with no problem and no change, and pass the same check the server makes on a save. The text stays plain: no bold, no links, no numbered lists.

## What is true (the facts the wording rests on)

Checked in the repo on 7 Dec 2026; the agent could not read the production database, so it does not know what is published there today. If a policy is already published, compare it with these drafts before replacing it.

- **Sign-in:** by mobile number and a one-time code sent by text message. There is no password. A visitor can browse without signing in. A customer may add an email to the account and confirm it with a link (only when `FLAG_CUSTOMER_EMAIL` is on).
- **What is stored about a person:** the mobile number, a name, an optional email, and what they typed in an enquiry (name, phone number, optional email, message). Posters also give a private contact email. Listing details and photos are stored for the home or project posted.
- **Who sees an enquiry:** the person who posted the home, or the builder or agent of the project, on their dashboard (name, phone, message). The poster's email notice carries the enquirer's name only. Details in `docs/legal/enquiry-mail-policy-drafts.md`.
- **Reviewed before it goes live:** a posted home is reviewed by the findsprop team before visitors can see it (moderation queue).
- **Payments:** the app takes **no payments itself** (the comment in `src/features/legal/content/refund.ts`). What the owner sells (sponsor ads, featured listings) and how it is paid is the owner's to say, which is why the Refund policy is mostly brackets.
- **Service providers:** a text message service for sign-in codes; Resend for email; Supabase for the database and sign-in (production project is in India); Vercel for hosting; Ola Maps for place search (only the text typed in the place box is sent; already in the placeholder privacy text); Google Analytics only after the visitor presses Accept on the cookie banner. The owner's reviewer should add each provider's legal name and country.
- **Retention (provisional, DEC-28, `docs/runbooks/retention.md`):** enquiries 24 months; project leads 24 months; form submissions 12 months; project events 12 months; call log lines 12 months; short-lived technical records 7 days or less. The audit log is kept.
- **Cookies and browser storage:** listed on the Cookie information page (`src/features/legal/content/cookies.ts`); the Privacy text only points to it.
- **Account deletion:** a signed-in person can delete their account; enquiries they sent are kept for the periods above. **The agent did not trace exactly what deletion removes: confirm before approving the "Your choices" section.**
- **Contact address:** `support@findsprop.com` (the reply-to address of the mail templates).
- **Not in these drafts because the feature is off or not live yet:** the AI assistant (`docs/legal/ai-chat-policy-drafts.md`), buyer interest and sharing with builders (`docs/legal/buyer-interest-policy-draft.md`), the confirmed email and the contact email for posters (`docs/legal/enquiry-mail-policy-drafts.md`). Add each of those paragraphs to the Privacy text, as a new `##` section, only when its feature is switched on.

## Points for the legal reviewer

- The law the owner works under is India's: the Digital Personal Data Protection Act 2023 and the Information Technology Act 2000. The agent wrote the drafts in plain words and did not check them against either Act.
- The Terms say findsprop is a listing platform and is not a party to a sale, rent or lease between people. Check this matches how the owner wants to be seen (and whether a real estate agents' rule applies).
- The Terms and the Refund policy say how a complaint is raised and who decides. The court city and the registered address are the owner's.
- State the real retention periods once DEC-28 is confirmed.

## Text 1: Privacy Policy (paste into /admin/privacy)

```markdown
# Privacy Policy

This policy explains what findsprop asks you for, why we ask, who sees it, and how long we keep it. We ask for as little as we can. We do not sell your details. You can ask us to show, correct or delete what we hold about you at any time.

## Who we are

findsprop is run by [company name], [registered address]. You can reach us at support@findsprop.com.

## What we collect

We collect only what the site needs to work. Browsing needs nothing from you. Signing in, sending an enquiry and posting a home need the details below.

Table: What we collect, why, who sees it and how long we keep it

| Data                                                                 | Why we ask                                                                                                            | Who sees it                                                                     | How long                                         |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------ |
| Mobile number                                                        | To sign you in with a code sent by text message, and to let a builder or owner call you back when you send an enquiry | You, our team, our text message provider, and the owner or builder you write to | While your account exists [owner: confirm]       |
| Name                                                                 | To address you and to tell the owner or builder who wrote                                                             | You, our team, and the owner or builder you write to                            | While your account exists [owner: confirm]       |
| Email address (optional)                                             | To send you a confirmation, and to keep your account safe                                                             | You, our team and our email provider                                            | While your account exists [owner: confirm]       |
| Enquiry details: your name, phone number, optional email and message | To pass your enquiry to the person who posted the home or project                                                     | You, our team, and the owner, agent or builder you wrote to                     | 24 months [owner: confirm]                       |
| Listing details and photos                                           | To show the home or project you post to visitors, after our team has reviewed it                                      | Everyone who visits the site, once published                                    | While the post is live, and then [owner: period] |
| What you do on the site, such as pages visited                       | To count visits and improve the site. Only if you press Accept on the cookie banner                                   | Our team and Google Analytics                                                   | Up to 2 years                                    |

## How we use it

- To sign you in and keep your account safe.
- To pass your enquiry or visit request to the person you chose.
- To show the homes and projects people post, after we have reviewed them.
- To send the messages you ask for, such as a sign-in code or an enquiry confirmation.
- To find and stop misuse, spam and fraud.
- To understand how the site is used, only if you accept analytics cookies, so we can improve it.

## Who we share it with

When you send an enquiry, the owner, agent or builder you wrote to can see your name, phone number and message on their dashboard. We do not give your details to anyone else for their own use.

Some companies help us run the site, and they handle your details for us only to do that job. They are: a text message service that sends sign-in codes, an email service (Resend), our database and sign-in service (Supabase), our hosting service (Vercel), and Google Analytics, only if you accept it. [owner and reviewer: legal names and countries of each company.]

When you type a place in a search box, the text you type is sent to Ola Maps to find matching places. Nothing else about you is sent to Ola Maps.

We may share details if the law or a court orders us to.

## How long we keep it

We keep your details only as long as we need them. Enquiries are deleted 24 months after they were sent. Short-lived technical records, such as the count that limits repeated requests, are deleted within days. Records of changes made by our team are kept so we can show who changed what. [owner and reviewer: confirm each period before publishing.]

## Your choices

You can ask us to show you what we hold about you, to correct it, or to delete it. You can also take back a permission you gave us. You can delete your account when you are signed in. [owner: confirm what deleting an account removes.] To ask for anything else, write to support@findsprop.com and we will answer within [period]. If you are not happy with our answer, you may complain to the Data Protection Board of India.

## Cookies

We use a few cookies and browser storage entries to keep you signed in and to remember your choices. The Cookie information page lists each one, why we use it and for how long.

## Security

We protect your details with sign-in codes, limits on access for our team, and secure connections. No service is perfectly safe, so please keep your phone and your sign-in codes to yourself.

## Changes

If we change this policy in a way that matters to you, we will put the new text on this page with a new date, and tell you on the site before it starts. [owner: say whether you will also write to signed-in users.]

## Contact us

Write to support@findsprop.com, or to [company name], [postal address].
```

## Text 2: Terms of Use (paste into /admin/terms)

```markdown
# Terms of Use

These terms are the rules for using findsprop. By using the site you agree to them. If you do not agree, please do not use it. We have tried to write them in plain words.

## Using findsprop

findsprop is a place where people post homes and builders post projects, and where visitors look for them and get in touch. We are not a party to a sale, a rent or a lease between people who meet here. Any deal is between you and the other person. Please check a home, its papers and the person yourself before you pay or sign anything.

## Your account

You sign in with your mobile number and a code we send by text message. Use your own number and keep the codes to yourself. You are responsible for what happens under your account. Tell us at once at support@findsprop.com if someone else has used it. You must be at least 18 years old to post a home or to send an enquiry. [owner: confirm the age.]

## Listings and content

If you post a home, a project, a photo or a message, you promise that it is true, that it is yours to post, and that it does not break anyone's rights or the law. Our team reviews a post before it goes live, and we may refuse it, change how it is shown, or take it down. A review is not a promise that a post is correct. Posting is free unless we have told you otherwise before you post. [owner: confirm.]

You keep your rights to what you post. You allow us to show it on findsprop, and to copy and resize it as needed for that, for as long as it is on the site.

## Enquiries

When you send an enquiry, we pass your name, phone number and message to the person who posted the home or project. They may call or write to you. Please send an enquiry only when you mean it, and only about a home or a project you are interested in. We cannot promise that anyone will answer, or how quickly.

## Builders and sponsors

Some homes and projects, banners and builder pages are paid for by builders and agents. They are marked on the site, and they may be shown higher or more often. A builder or sponsor is responsible for what is in its own banner, page and listings. Being shown on findsprop does not mean we recommend a builder, a project or a price. [owner: confirm how paid items are marked, and what the builder agreement says about content.]

## What you must not do

- Do not post anything false, misleading or illegal, or a home you have no right to advertise.
- Do not use anyone else's phone number, name or photos as your own.
- Do not send spam, repeated or abusive messages, or enquiries you do not mean.
- Do not copy the site's listings in bulk, or use programs to collect them, without our written yes.
- Do not try to break into the site, slow it down, or get around its limits.

## Our responsibility

We work to keep findsprop correct and running, but we cannot promise that every post is accurate, that every home is still available, or that the site will always work without a break. We are not responsible for what people post, for what happens between you and another person, or for a loss that comes from relying on a post. Nothing in these terms takes away a right the law gives you. [owner and reviewer: the limit of our responsibility.]

## Changes

We may change these terms. We will put the new text on this page with a new date, and tell you on the site before a change that matters to you starts. If you keep using findsprop after that, you accept the new terms.

## Governing law

These terms follow the laws of India. A dispute is heard in the courts of [city], India. [owner and reviewer: confirm.]

## Contact us

Questions or complaints: support@findsprop.com, or [company name], [postal address]. [owner: name of the person who handles complaints, and how fast we answer.]
```

## Text 3: Refund policy (paste into /admin/refund)

Almost all of this is the owner's to decide: the app takes no payments itself, so the agent does not know what customers pay for. The text below is a plain frame with every decision in brackets.

```markdown
# Refund policy

This page says when findsprop gives your money back and how to ask. [owner: one or two sentences, for example "It covers payments to findsprop for sponsor placements and featured listings."]

## What this covers

This policy covers [owner: what customers pay findsprop for, for example sponsor banners and featured listings]. Browsing, signing in, posting a home and sending an enquiry are free. [owner: confirm.] It does not cover any money you pay to another person, such as an owner, a builder or an agent. Those payments are between you and them.

## When we refund

- [owner: case one, for example "We could not show your item as agreed."]
- [owner: case two, for example "You were charged twice for the same item."]
- [owner: case three.]

## When we do not refund

- [owner: case one, for example "The item has already been shown for the whole period you paid for."]
- [owner: case two, for example "Your post was taken down because it broke the Terms of Use."]

## How to ask for a refund

Write to support@findsprop.com within [number] days of the payment. Tell us your name, the mobile number on your account, the date and the amount of the payment, and why you are asking. We may ask you for more details.

## How long it takes

We will answer within [number] days. If we agree, we will pay the money back to [owner: the way it was paid, for example "the same account or card you paid from"] within [number] days. [owner: say whether any fee is kept.]
```

## Where the approved wording goes

1. Admin, Privacy, Terms or Refund policy: paste, preview, Save draft, then Publish (super admin). The page then shows the new text with today's date and the next version number.
2. The placeholder text in `src/features/legal/content/` only changes if the owner wants it replaced in the code as well (a normal change, class C1).
3. When the AI assistant, buyer interest or the confirmed email goes live, add their paragraphs from the other drafts as new sections of the Privacy text, then publish again.
