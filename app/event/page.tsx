import type { Metadata } from "next";
import EventsView from "@/components/events/EventsView";
import { blogFont } from "@/lib/blog-font";
import { eventsNow } from "@/lib/events";
import "../../styles/landing.css";
import "../../styles/events.css";

// An event leaves the list the morning after it: the page is made again every hour.
export const revalidate = 3600;

const description = "Parties and conferences in Lagos this December. Get your ticket and book your ride on WhatsApp.";
export const metadata: Metadata = {
  title: "Events",
  description,
  alternates: { canonical: "/event" },
  openGraph: { title: "Wheelers Events", description, url: "/event" },
  twitter: { title: "Wheelers Events", description },
};

export default function EventsPage() {
  const { events, december } = eventsNow();
  return (
    <div className={`wh ${blogFont.variable}`}>
      <EventsView events={events} december={december} />
    </div>
  );
}
