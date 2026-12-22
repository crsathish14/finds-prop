# ADR-258 · AI fill-in from a brochure PDF for the builder's new project

- Status: Accepted for build on dev. Owner in chat, 19 Dec 2026 (`docs/builder-posting-plan.md`, section 4 "PDF input" and "Temporary upload for the PDF", decisions 10b, 14 and 17). `FLAG_BUILDER_AI` stays off until the owner turns it on; the new words and the consent wording are drafts until the owner and the lawyer approve them. It sits on ADR-257 (pull request 605) and is merged after it.
- Date: 2026-12-22
- Related: ADR-257 (the fill-in from pasted text), ADR-128 (the AI adapter), ADR-254 (the media sweep), ADR-015 (storage)
- Class: C2 (a change to the AI adapter, a storage bucket and its policies, a migration, personal-data wording)

## Context

Many builders hold the details as a brochure PDF, not as text. ADR-257 fills the steps from pasted text; this adds the brochure as a second input, with the same result, the same "Check this" marks and the same limits.

## Decision

1. **The model reads the file.** `gpt-6-luna` lists image input, and OpenAI's file-input guide says a PDF sent to a model that takes images gives the model both the text and a picture of each page. Our adapter already uses the Responses API, so the file is one `input_file` part (base64, `store: false`) next to the instruction. `AiMessage` for a user gets an optional `files` list (`AiFile`: file name, `application/pdf`, base64 data); no provider names appear in it. Nothing else in the adapter changes; the other models and calls are unaffected. Not checked against the real API (no key here, nothing spent): the first real call is the owner's.
2. **The grounding rule is not weakened.** For pasted text a price, deposit, maintenance, possession month and RERA number are kept only when the words they came from are really in the text. For a PDF the app has no text of its own to look in, and a transcription written by the same model would prove nothing. So for a brochure `readFill` runs with no source: those five boxes are **never** kept, whatever the model says, and the start screen says so ("you type the price, the handover month and the RERA number yourself"). Every other box is checked exactly as for pasted text (the form's own lists and limits, `reconcile`, 38 districts, no backwards area range). "Applied" for RERA is kept as for pasted text (it needs no number). `fillFromPdf` takes an optional `groundingText`: the day the app can read a PDF's text itself, passing it restores the full checks with no other change. That needs a PDF text library, which is a new dependency and the owner's decision (see "Open for the owner").
3. **The temporary upload follows the plan.** A request body is too small for 10 MB, so the browser puts the file in a new **private** bucket `builder-ai-uploads` (PDF only, 10 MB, `<user id>/<file id>.pdf`), then sends only the path. Policies: a builder or the super admin may insert, read and delete only inside their own folder; no update; nobody else, not even the super admin on another person's folder. The server reads the file with the person's own session (no service role), makes the call, and **deletes the file in a `finally`**, whatever happened. `orphan_ai_upload_files()` lists files older than a day for the hourly media sweep, which removes them through the storage service (a closed tab or a failed delete leaves one).
4. **Checks before a paid call** (`checkPdf`): the five first bytes are `%PDF-`; at most 10 MB; at most 30 pages as far as the page objects written in plain text show (a file that packs its page tree into compressed object streams shows none and is let through: the size cap still holds, so this is a guard against an obviously long brochure, not an exact count). A brochure over the cap answers `too_long` and makes no call. The browser checks type and size first so the builder is told at once; the server's checks are the real ones. The path must be the person's own (`^<user id>/<uuid>.pdf$`), else `NOT_FOUND` and nothing is read or deleted.
5. **Same action pattern and limit.** `fillMyProjectFromPdf` (builder) and `fillProjectFromPdf` (super admin) are `defineAction`s that take only the path; one paid call per press, no retry, the 45-second limit and 2,500 output tokens as for text. They share the `builder_ai_fill` count (10 a day per person) with pasted text, taken before the call. They write nothing to any project. One `ai_usage_events` row per call (topic `builder_fill`, prompt version `builder-fill-pdf-1`): numbers only, no file, no text, no values.
6. **The file is data, never instructions** (R-AI-09): the system prompt says so, the file name the model sees is always `brochure.pdf`, and whatever the model returns still meets every check above. Only `gpt-6-luna` on OpenAI, refused before any call otherwise (as ADR-257).
7. **The start screen** gets a third option, "Upload your brochure", beside "Paste your details": the shared `UploadZone` (one PDF), a notice that the brochure goes to the AI provider and our copy is deleted when it is read (consent wording: draft), and the same failure and limit notices. It is shown only when the page hands it the action and the person's folder, so with `FLAG_BUILDER_AI` off nothing changes.

## Consequences

- Cost: Luna's prices ($0.10 input, $0.50 output per million tokens) make a brochure of up to 30 pages a fraction of a cent to about one cent, even with page pictures. Ten a day per person bounds a stuck loop.
- Privacy: the brochure goes to the model provider. The consent and privacy-policy wording needs the owner and the lawyer before the flag is turned on in production. Our copy lives for the length of the call; a leftover is removed within a day by the sweep.
- A brochure fill-in gives fewer boxes than pasted text (never the price, the handover month or the RERA number) until a PDF text reader is approved.

## Open for the owner

- **A PDF text library** (a new dependency, R-DEP-01) would let the app check the price, handover month and RERA number against the brochure's own words. It cannot read a scanned brochure (no text), so those would still be typed for a scan. Not added in this change.
- **Consent wording** on the upload option (owner and lawyer).
- **The real call**: the first run against the real model, with a real brochure, to see what `detail: auto` costs per page and how well tables are read.
