import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { userAgent } from "next/server";
import StoreBadges from "@/components/landing/StoreBadges";
import { PLAY_STORE_URL } from "@/lib/landing-links";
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
 * wheelersng.com/download (Timi, 10 Dec 2026): an Android phone goes straight to Google Play. An iPhone gets the App
 * Store button and is asked to open the App Store app at once (iOS lets a page open the store only that way or by a
 * tap; a redirect to the web App Store ended on a blank page inside WhatsApp). Anyone else sees both buttons.
 */
export default async function DownloadPage() {
  const { os } = userAgent({ headers: await headers() });
  const store = storeFor(os);
  if (store === "play-store") redirect(PLAY_STORE_URL);
  const iphone = store === "app-store";

  return (
    <main className="wh wh-download">
      <IpadToAppStore iphone={iphone} />
      <h1>Get the Wheelers app</h1>
      <StoreBadges sameTab only={iphone ? "app-store" : undefined} />
    </main>
  );
}
