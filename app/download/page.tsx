import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { userAgent } from "next/server";
import StoreBadges from "@/components/landing/StoreBadges";
import { APP_STORE_URL, PLAY_STORE_URL } from "@/lib/landing-links";
import { storeFor } from "@/lib/store-for-device";
import IpadToAppStore from "./ipad-to-app-store";
import "../../styles/landing.css";

export const metadata: Metadata = {
  title: "Get the Wheelers app",
  description: "Ride and drive with Wheelers. Download the app on the App Store or Google Play.",
  alternates: { canonical: "/download" },
  openGraph: {
    title: "Get the Wheelers app",
    description: "Ride and drive with Wheelers. Download the app on the App Store or Google Play.",
    url: "/download",
  },
};

/**
 * wheelersng.com/download (Timi, 10 Dec 2026): an iPhone goes straight to the App Store, an Android phone straight to
 * Google Play. Anyone else (a computer, a link preview) sees the two buttons.
 */
export default async function DownloadPage() {
  const { os } = userAgent({ headers: await headers() });
  const store = storeFor(os);
  if (store === "app-store") redirect(APP_STORE_URL);
  if (store === "play-store") redirect(PLAY_STORE_URL);

  return (
    <main className="wh wh-download">
      <IpadToAppStore />
      <h1>Get the Wheelers app</h1>
      <StoreBadges />
    </main>
  );
}
