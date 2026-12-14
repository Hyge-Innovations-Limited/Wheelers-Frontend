import type { Metadata } from "next";
import { ReferralTermsPage } from "../referral-terms";

export const metadata: Metadata = {
  title: "Invite drivers and riders",
  description: "Invite a driver for ₦500 cash, or a rider for ₦500 fee credit, after their first ride.",
  alternates: { canonical: "/referrals/drivers" },
  openGraph: { title: "Invite drivers and riders | Wheelers", url: "/referrals/drivers" },
};

export default function DriverReferralTermsPage() {
  return (
    <ReferralTermsPage
      eyebrow="Referrals · Drivers"
      title="Invite drivers and riders"
      lines={[
        "Share your code or link from the app.",
        "They must be new to Wheelers.",
        "A driver you invite: ₦500 cash after their first trip. You can withdraw it.",
        "A rider you invite: ₦500 fee credit after their first ride. It pays your Wheelers fees first.",
        "Up to 25 rewards a month, drivers and riders together.",
        "Fee credit can't be withdrawn and doesn't end.",
        "Fake or refunded trips lose the reward.",
      ]}
    />
  );
}
