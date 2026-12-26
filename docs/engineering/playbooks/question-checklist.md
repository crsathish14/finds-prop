# Question checklist

What Claude must settle before it builds a developer's task (`start-task.md`). Every task uses `all` plus each type that fits; a task that only changes words uses `wording` alone. In the brief each topic gets its own line: `- [topic] question → answer`, or `- [topic] Not relevant: reason`.

**This list learns.** When the owner says "Claude should have asked this", add the missing question here, under the type it belongs to, with a new topic name. The next task of every developer covers it, because a hook reads this file. Remove a topic only when the owner says so.

## all: every task except one that only changes words

- `all-people`: Who is this for (visitor, customer, builder, admin), and who must not see it?
- `all-done`: What exactly should happen when it is finished? Give one real example.
- `all-existing`: For each existing feature the change touches: should it change too, or stay as it is?
- `all-devices`: Is anything different on a phone and on a computer?
- `all-words`: What are the exact words on the screen, and has the owner agreed them?
- `all-limits`: What is not part of this task?

## wording: only changes words that are already there

- `wording-text`: What is the exact old text and the exact new text?
- `wording-places`: Where else do the same words appear, and should they change there too?
- `wording-agreed`: Has the owner agreed the new words?

## page: a new page or a new part of a page

- `page-design`: Is there an approved design or picture to follow?
- `page-access`: Can everyone open it, or only signed-in people or one kind of user?
- `page-way-in`: How do people reach it (menu, button, link)?
- `page-empty`: What shows when there is nothing to show yet, and when loading fails?
- `page-search-engines`: Should Google find it?

## form: a form or its fields

- `form-fields`: Which fields are there, which are required, and what may be typed in each?
- `form-errors`: What does the person see when something is wrong?
- `form-receiver`: Who receives the answers, and where do they read them?
- `form-after`: What happens right after sending, and when somebody sends it twice?
- `form-old-entries`: What happens to entries that were saved before this change?

## list: a list, search, filter or sort

- `list-order`: What comes first, and can people change the order?
- `list-filters`: Which filters are there, and what happens when several are used together?
- `list-empty`: What shows when nothing matches?
- `list-many`: What happens when there are hundreds of results?

## bug: something works wrongly today

- `bug-steps`: What are the exact steps to repeat it, on which page and device?
- `bug-expected`: What should happen instead?
- `bug-since`: Since when, and for everybody or only some people?
- `bug-wrong-data`: Did it save wrong information that must be corrected?

## look: colours, spacing, pictures or layout

- `look-where`: Exactly which places should change? Name the pages.
- `look-shared`: The same part is used on other pages: should it change there too?
- `look-example`: Is there a picture or an existing page to match?

## message: an email, SMS or notification

- `message-when`: What makes it go out, and how often at most?
- `message-receiver`: Who gets it, and can they stop it?
- `message-failure`: What happens when it cannot be delivered?
- `message-cost`: Does sending it cost money, and has the owner agreed?

## database: what the site saves

- `database-existing`: What should happen to records that already exist?
- `database-access`: Who may see, change and delete this information?
- `database-personal`: Is it personal information, and how long is it kept?

## payment: money, prices or invoices

- `payment-amount`: How is the exact amount worked out, with tax and rounding?
- `payment-failure`: What happens when a payment fails or is made twice?
- `payment-refund`: Can it be refunded, and by whom?

## legal: privacy, terms, consent or refund text

- `legal-approved`: Who approved the exact text, and when?
- `legal-date`: From which date does it apply, and must people agree again?
