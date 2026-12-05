import LandingFooter from "@/components/landing/LandingFooter";
import LandingNav from "@/components/landing/LandingNav";
import type { ListedEvent } from "@/lib/events";
import Baubles from "./Baubles";
import EventList from "./EventList";
import FestiveSky from "./FestiveSky";

export default function EventsView({ events, december }: { events: ListedEvent[]; december: boolean }) {
  return (
    <div className="we">
      {december ? <FestiveSky /> : null}
      <LandingNav home="/" />
      <main className="we-main">
        <div className={`wh-container we-head${december ? " we-head--balls" : ""}`}>
          {december ? <Baubles /> : null}
          <h1>Lagos this <span className="wh-serif">December</span></h1>
          <p>Get your ticket. Book your ride on WhatsApp.</p>
        </div>
        <div className="wh-container we-list">
          <EventList events={events} />
        </div>
      </main>
      <LandingFooter home="/" />
    </div>
  );
}
