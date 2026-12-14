import type { Metadata } from "next";
import { ReferralTermsPage } from "../referral-terms";

export const metadata: Metadata = {
  title: "Invite friends, get ride credit",
  description: "Invite a friend to Wheelers and get ₦500 ride credit after their first ride.",
  alternates: { canonical: "/referrals/riders" },
  openGraph: { title: "Invite friends, get ride credit | Wheelers", url: "/referrals/riders" },
};

export default function RiderReferralTermsPage() {
  return (
    <ReferralTermsPage
      eyebrow="Referrals · Riders"
      title="Invite friends, get ride credit"
      lines={[
        "Share your code or link from the app or WhatsApp.",
        "Your friend must be new to Wheelers.",
        "When their first ride ends, you get ₦500 ride credit.",
        "Ride credit pays for rides paid from your wallet. Not cash rides.",
        "It can't be withdrawn or sent to anyone.",
        "Each ₦500 ends 40 days after it's added. What's left is removed.",
        "Fake or refunded rides lose the reward.",
      ]}
    />
  );
}
