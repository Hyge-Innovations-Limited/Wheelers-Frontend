import type { Metadata } from "next";
import StatusView from "@/components/status/StatusView";
import { blogFont } from "@/lib/blog-font";
import { readStatus } from "@/lib/status";
import "../../styles/landing.css";
import "../../styles/status.css";

// Keep the same as STATUS_REVALIDATE.
export const revalidate = 30;

const description = "Is Wheelers working? Booking on WhatsApp, the rider and driver apps, payments and maps, now and for the last 90 days.";
export const metadata: Metadata = {
  title: "Status",
  description,
  alternates: { canonical: "/status" },
  openGraph: { title: "Wheelers Status", description, url: "/status" },
  twitter: { title: "Wheelers Status", description },
};

export default async function StatusPage() {
  const status = await readStatus();
  return (
    <div className={`wh ${blogFont.variable}`}>
      <StatusView status={status} />
    </div>
  );
}
