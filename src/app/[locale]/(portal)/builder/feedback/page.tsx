import type { Metadata } from "next";
import { FeedbackForm, getMyFeedback, MyFeedbackList, sendFeedback } from "@/features/feedback";
import { getTranslate } from "@/features/site";

// The portal layout already says the page is never indexed.
export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslate();
  return { title: translate("builderPortal.feedback.metaTitle") };
}

/**
 * The builder's feedback page: one message box, and below it the messages they sent with whether each was reviewed.
 * The list is read as the signed-in builder, so the database returns only their own; the role gate in the layout has
 * already sent anyone else away.
 */
export default async function BuilderFeedbackPage() {
  const mine = await getMyFeedback();
  return (
    <FeedbackForm actions={{ send: sendFeedback }}>
      <MyFeedbackList items={mine} />
    </FeedbackForm>
  );
}
