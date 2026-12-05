import { WHATSAPP_URL } from "./landing-links";

/**
 * Lagos parties this December (Timi, 5 Dec 2026), for /event. A campaign page: Wheelers sells no ticket, each one is
 * got on the organiser's own page. Every line here was read on that page on 5 Dec 2026; where the page gives no
 * start time or price, none is shown.
 */
export type PartyEvent = {
  id: string;
  name: string;
  /** Who is on stage. */
  act?: string;
  /** The day in Lagos, YYYY-MM-DD. */
  date: string;
  /** When it starts in Lagos, HH:MM. */
  time?: string;
  venue: string;
  area: string;
  price?: string;
  ticketUrl: string;
};

const LEKKI_COLISEUM = { venue: "The Lekki Coliseum", area: "Lekki Phase 1" };
const DETTY_VILLAGE = { venue: "Detty December Village", area: "Lagos" };
const EKO_HOTEL = { venue: "Eko Hotel and Suites", area: "Victoria Island" };

export const PARTY_EVENTS: PartyEvent[] = [
  { id: "lagos-feat-paris", name: "Lagos feat. Paris Festival", act: "Adekunle Gold and Tayc", date: "2026-12-11", time: "19:00", venue: "J. Randle Centre for Yorùbá Culture & History", area: "Onikan, Lagos Island", price: "From ₦39,500", ticketUrl: "https://www.nairabox.com/events/lagos-feat-paris-festival" },
  { id: "detty-wizkid", name: "Detty December Fest: Grand Opening Concert", act: "Wizkid", date: "2026-12-18", time: "18:00", ...DETTY_VILLAGE, price: "From ₦50,000", ticketUrl: "https://tix.dot360.co/event/detty-december-festival-grand-opening-event" },
  { id: "captain-bnxn", name: "The Captain BNXN", act: "BNXN", date: "2026-12-19", time: "17:00", ...LEKKI_COLISEUM, price: "From ₦35,000", ticketUrl: "https://www.nairabox.com/events/the-captain-bnxn" },
  { id: "voltage-rave", name: "Party Like Lagos: Voltage Rave Experience 1.0", act: "DJ Muziaskill", date: "2026-12-19", time: "19:00", venue: "By Beno Hotel", area: "Km 22, Lagos-Badagry Expressway", ticketUrl: "https://tivavo.com/events/party-like-lagos-with-dj-muziaskill" },
  { id: "owambe-party", name: "The Owambe Party", date: "2026-12-20", time: "17:00", venue: "Amore Gardens", area: "Lekki Phase 1", price: "From ₦100,000", ticketUrl: "https://www.nairabox.com/events/theowambeparty" },
  { id: "plug-the-ox", name: "Plug the OX Concert", act: "Oxlade", date: "2026-12-21", time: "17:00", ...LEKKI_COLISEUM, price: "From ₦35,000", ticketUrl: "https://www.nairabox.com/events/plug-the-ox-concert" },
  { id: "rhythm-unplugged", name: "Coca-Cola Rhythm Unplugged", act: "Lil Baby, Kehlani and Yung Miami", date: "2026-12-21", time: "19:00", ...EKO_HOTEL, ticketUrl: "https://cene.xyz/event-details/ed5bb1-coca-cola-rhythm-unplugged-21-december" },
  { id: "detty-lauryn-hill", name: "Detty December Fest", act: "Ms. Lauryn Hill, YG Marley and Zion Marley", date: "2026-12-21", ...DETTY_VILLAGE, price: "From ₦50,000", ticketUrl: "https://tix.dot360.co/event/lauryn-hill-ft-wyclef-jean-yg-marley-zion-marley" },
  { id: "blownboy", name: "BLOWNBOY", act: "Ruger", date: "2026-12-22", time: "17:00", ...LEKKI_COLISEUM, price: "From ₦35,000", ticketUrl: "https://www.nairabox.com/events/blownboy" },
  { id: "flytime-day-1", name: "Flytime Fest 2026: Day 1", act: "Latto, Sexyy Red and A Boogie wit da Hoodie", date: "2026-12-22", time: "19:00", ...EKO_HOTEL, ticketUrl: "https://cene.xyz/event-details/003ddf-flytime-fest-2026-day-1-22-december" },
  { id: "lagos-homecoming", name: "Lagos Homecoming", date: "2026-12-23", time: "16:00", venue: "Kyma Beach Club", area: "Elegushi Beach, Ikate", price: "Free before 5:30 PM", ticketUrl: "https://www.nairabox.com/events/lagos-homecoming" },
  { id: "og-thank-you", name: "The OG Thank You Concert", act: "Mr. P", date: "2026-12-23", time: "17:00", ...LEKKI_COLISEUM, price: "From ₦35,000", ticketUrl: "https://www.nairabox.com/events/the-og-thank-you-concert" },
  { id: "detty-christmas-eve", name: "Detty December Fest: Christmas Eve Special", act: "DJ Tunez & Friends", date: "2026-12-24", ...DETTY_VILLAGE, price: "From ₦25,000", ticketUrl: "https://tix.dot360.co/event/detty-december-festival-christmas-eve-special" },
  { id: "detty-christmas-day", name: "Tungba Christmas: Christmas Day Special", date: "2026-12-25", ...DETTY_VILLAGE, price: "From ₦25,000", ticketUrl: "https://tix.dot360.co/event/detty-december-festival-christmas-eve-special-copy" },
  { id: "detty-summer-walker", name: "Detty December Fest", act: "Summer Walker and Fridayy", date: "2026-12-27", ...DETTY_VILLAGE, price: "From ₦50,000", ticketUrl: "https://tix.dot360.co/event/detty-december-fest-ft-summer-walker" },
  { id: "detty-young-thug", name: "Detty December Fest", act: "Young Thug", date: "2026-12-28", ...DETTY_VILLAGE, price: "From ₦50,000", ticketUrl: "https://tix.dot360.co/event/young-thug" },
  { id: "big-performer", name: "The Big Performer Live in Lagos", act: "Blaqbonez", date: "2026-12-30", time: "19:00", venue: "Queens Park Events Center", area: "Oniru, Victoria Island", price: "From ₦20,000", ticketUrl: "https://www.nairabox.com/events/the-big-performer-tickets" },
];

/** Lagos is an hour ahead of UTC all year. */
const lagos = (date: string, time: string) => Date.parse(`${date}T${time}:00+01:00`);

/** A party is listed until 6 the next morning: these run past midnight. */
export const stillOn = (event: PartyEvent, now: number) => now < lagos(event.date, "06:00") + 86_400_000;

/** What is still to come, the soonest first; on one day, the earlier start first and one without a time last. */
export const upcomingEvents = (now: number) =>
  PARTY_EVENTS.filter((event) => stillOn(event, now)).sort((a, b) => lagos(a.date, a.time ?? "23:59") - lagos(b.date, b.time ?? "23:59"));

/** What the page shows at this moment: the parties still to come, and whether it is December in Lagos. */
export function eventsNow() {
  const now = Date.now();
  return { events: upcomingEvents(now), december: new Intl.DateTimeFormat("en-GB", { month: "numeric", timeZone: "Africa/Lagos" }).format(now) === "12" };
}

const part = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "Africa/Lagos" }).format(lagos(date, "12:00"));

/** The date tile: SAT / 19 / DEC. */
export const eventDay = (date: string) => ({
  weekday: part(date, { weekday: "short" }),
  day: part(date, { day: "numeric" }),
  month: part(date, { month: "short" }),
});

/** "17:00" as 5 PM, "17:30" as 5:30 PM. */
export function eventTime(time: string) {
  const [hour, minute] = time.split(":").map(Number);
  return `${hour % 12 || 12}${minute ? `:${String(minute).padStart(2, "0")}` : ""} ${hour < 12 ? "AM" : "PM"}`;
}

/** Book a ride: our WhatsApp chat opens with the venue already written. */
export const rideUrl = (event: PartyEvent) =>
  `${WHATSAPP_URL}?text=${encodeURIComponent(`Hi Wheelers, I need a ride to ${event.venue}, ${event.area}.`)}`;
