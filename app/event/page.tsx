import type { Metadata } from "next";
import EventsView from "@/components/events/EventsView";
import { blogFont } from "@/lib/blog-font";
import { eventsNow } from "@/lib/events-live";
import "../../styles/landing.css";
import "../../styles/events.css";

// The page is made again every 15 minutes: an event leaves the list the morning after it, and what the events
// worker changed (a date, a price, sold out, one taken down, one added) shows. Keep the same as EVENTS_REVALIDATE.
export const revalidate = 900;

const description = "Parties and conferences in Lagos this December. Get your ticket and book your ride on WhatsApp.";
export const metadata: Metadata = {
  title: "Events",
  description,
  alternates: { canonical: "/event" },
  openGraph: { title: "Wheelers Events", description, url: "/event" },
  twitter: { title: "Wheelers Events", description },
};

export default async function EventsPage() {
  const { events, december } = await eventsNow();
  return (
    <div className={`wh ${blogFont.variable}`}>
      <EventsView events={events} december={december} />
    </div>
  );
}
