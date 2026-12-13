import type { Metadata } from "next";
import { ReviewInbox } from "@/components/studio/review-inbox";

export const metadata: Metadata = { title: "Review corrections", robots: { index: false } };
export default function Review() {
  return <ReviewInbox />;
}
