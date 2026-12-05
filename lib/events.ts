import { WHATSAPP_URL } from "./landing-links";

/**
 * Lagos parties and conferences this December (Timi, 5 Dec 2026), for /event. A campaign page: Wheelers sells no
 * ticket, each one is got on the organiser's own page. Every line here was read on that page on 5 Dec 2026; where
 * the page gives no start time or price, none is shown. The poster is the organiser's own, shown from their address.
 */
export type EventKind = "party" | "conference";
export type ListedEvent = {
  id: string;
  kind: EventKind;
  name: string;
  /** Who is on stage. */
  act?: string;
  /** The day in Lagos, YYYY-MM-DD. */
  date: string;
  /** When it starts in Lagos, HH:MM. */
  time?: string;
  venue: string;
  area: string;
  /** "From ₦35,000", "Free". */
  price?: string;
  /** The organiser's poster. */
  image?: string;
  /** The ticket site says every ticket is gone. */
  soldOut?: boolean;
  ticketUrl: string;
};

const LEKKI_COLISEUM = { venue: "The Lekki Coliseum", area: "Lekki Phase 1" };
const DETTY_VILLAGE = { venue: "Detty December Village", area: "Lagos" };
const EKO_HOTEL = { venue: "Eko Hotel and Suites", area: "Victoria Island" };

/** Where each ticket site keeps its posters. */
const nairabox = (file: string) => `https://onburdstorageaccount.blob.core.windows.net/nairabox/events/${file}`;
const dotTix = (file: string) => `https://oauwyfki5yxftdbf.public.blob.vercel-storage.com/uploads/${file}`;
const cene = (file: string) => `https://cene.xyz/.netlify/images?url=https://s3.us-east-1.amazonaws.com/assets.cene/${file}&w=800`;
const eventbrite = (image: string, cut: string) =>
  `https://img.evbuc.com/https%3A%2F%2Fcdn.evbuc.com%2Fimages%2F${image.replaceAll("/", "%2F")}?${cut}`;
const luma = (file: string) =>
  `https://images.lumacdn.com/cdn-cgi/image/format=auto,fit=cover,dpr=2,background=white,quality=75,width=400,height=400/uploads/${file}`;

type Listing = Omit<ListedEvent, "kind">;

const PARTIES: Listing[] = [
  { id: "lagos-feat-paris", name: "Lagos feat. Paris Festival", act: "Adekunle Gold and Tayc", date: "2026-12-11", time: "19:00", venue: "J. Randle Centre for Yorùbá Culture & History", area: "Onikan, Lagos Island", price: "From ₦39,500", image: nairabox("a05f387c-b127-4f49-91d0-470500b3ebd8.webp"), ticketUrl: "https://www.nairabox.com/events/lagos-feat-paris-festival" },
  { id: "detty-wizkid", name: "Detty December Fest: Grand Opening Concert", act: "Wizkid", date: "2026-12-18", time: "18:00", ...DETTY_VILLAGE, price: "From ₦50,000", image: dotTix("msncf97h-d20130f5b9e1.webp"), ticketUrl: "https://tix.dot360.co/event/detty-december-festival-grand-opening-event" },
  { id: "captain-bnxn", name: "The Captain BNXN", act: "BNXN", date: "2026-12-19", time: "17:00", ...LEKKI_COLISEUM, price: "From ₦35,000", image: nairabox("c93b122e-3c9b-40f5-aed3-234c41ac6ee0.webp"), ticketUrl: "https://www.nairabox.com/events/the-captain-bnxn" },
  { id: "voltage-rave", name: "Party Like Lagos: Voltage Rave Experience 1.0", act: "DJ Muziaskill", date: "2026-12-19", time: "19:00", venue: "By Beno Hotel", area: "Km 22, Lagos-Badagry Expressway", image: "https://res.cloudinary.com/rx29o48g/image/upload/v1795453172/tivavo/events/posters/ece686db-a182-4244-bfbf-438b6385cc4d.jpg", ticketUrl: "https://tivavo.com/events/party-like-lagos-with-dj-muziaskill" },
  { id: "owambe-party", name: "The Owambe Party", date: "2026-12-20", time: "17:00", venue: "Amore Gardens", area: "Lekki Phase 1", price: "From ₦100,000", image: nairabox("4c6f5f9f-7367-4c12-a207-972f5a9d4f85.webp"), ticketUrl: "https://www.nairabox.com/events/theowambeparty" },
  { id: "plug-the-ox", name: "Plug the OX Concert", act: "Oxlade", date: "2026-12-21", time: "17:00", ...LEKKI_COLISEUM, price: "From ₦35,000", image: nairabox("39ebbb67-7d47-4296-81e1-297016f10ec5.webp"), ticketUrl: "https://www.nairabox.com/events/plug-the-ox-concert" },
  { id: "rhythm-unplugged", name: "Coca-Cola Rhythm Unplugged", act: "Lil Baby, Kehlani and Yung Miami", date: "2026-12-21", time: "19:00", ...EKO_HOTEL, image: cene("20878b35-c3f9-4ce9-8a09-a01c86ffa977.jpeg"), ticketUrl: "https://cene.xyz/event-details/ed5bb1-coca-cola-rhythm-unplugged-21-december" },
  { id: "detty-lauryn-hill", name: "Detty December Fest", act: "Ms. Lauryn Hill, YG Marley and Zion Marley", date: "2026-12-21", ...DETTY_VILLAGE, price: "From ₦50,000", image: dotTix("mwjgc24k-9780a1210514.webp"), ticketUrl: "https://tix.dot360.co/event/lauryn-hill-ft-wyclef-jean-yg-marley-zion-marley" },
  { id: "blownboy", name: "BLOWNBOY", act: "Ruger", date: "2026-12-22", time: "17:00", ...LEKKI_COLISEUM, price: "From ₦35,000", image: nairabox("2c599435-243c-433e-be7e-7b0a1b085196.webp"), ticketUrl: "https://www.nairabox.com/events/blownboy" },
  { id: "flytime-day-1", name: "Flytime Fest 2026: Day 1", act: "Latto, Sexyy Red and A Boogie wit da Hoodie", date: "2026-12-22", time: "19:00", ...EKO_HOTEL, image: cene("f4d228ce-eb9e-4470-9de8-4cb50974483f.jpeg"), ticketUrl: "https://cene.xyz/event-details/003ddf-flytime-fest-2026-day-1-22-december" },
  { id: "lagos-homecoming", name: "Lagos Homecoming", date: "2026-12-23", time: "16:00", venue: "Kyma Beach Club", area: "Elegushi Beach, Ikate", price: "Free before 5:30 PM", image: nairabox("07ed64de-395e-4145-988e-34f87ffe7416.webp"), ticketUrl: "https://www.nairabox.com/events/lagos-homecoming" },
  { id: "og-thank-you", name: "The OG Thank You Concert", act: "Mr. P", date: "2026-12-23", time: "17:00", ...LEKKI_COLISEUM, price: "From ₦35,000", image: nairabox("e09bf675-ee71-4cd0-9d59-ddfc1cff2cf2.webp"), ticketUrl: "https://www.nairabox.com/events/the-og-thank-you-concert" },
  { id: "detty-christmas-eve", name: "Detty December Fest: Christmas Eve Special", act: "DJ Tunez & Friends", date: "2026-12-24", ...DETTY_VILLAGE, price: "From ₦25,000", image: dotTix("mvaxh2i5-df65f59555fe.png"), ticketUrl: "https://tix.dot360.co/event/detty-december-festival-christmas-eve-special" },
  { id: "detty-christmas-day", name: "Tungba Christmas: Christmas Day Special", date: "2026-12-25", ...DETTY_VILLAGE, price: "From ₦25,000", image: dotTix("mx4fl22i-bd7efa78b42c.webp"), ticketUrl: "https://tix.dot360.co/event/detty-december-festival-christmas-eve-special-copy" },
  { id: "detty-summer-walker", name: "Detty December Fest", act: "Summer Walker and Fridayy", date: "2026-12-27", ...DETTY_VILLAGE, price: "From ₦50,000", image: dotTix("mwg76xfn-d4f13c103e50.webp"), ticketUrl: "https://tix.dot360.co/event/detty-december-fest-ft-summer-walker" },
  { id: "detty-young-thug", name: "Detty December Fest", act: "Young Thug", date: "2026-12-28", ...DETTY_VILLAGE, price: "From ₦50,000", image: dotTix("mwetmrhz-9a446228d0ec.webp"), ticketUrl: "https://tix.dot360.co/event/young-thug" },
  { id: "big-performer", name: "The Big Performer Live in Lagos", act: "Blaqbonez", date: "2026-12-30", time: "19:00", venue: "Queens Park Events Center", area: "Oniru, Victoria Island", price: "From ₦20,000", image: nairabox("cb0cb899-4682-461e-ad22-9492b81c6c6f.webp"), ticketUrl: "https://www.nairabox.com/events/the-big-performer-tickets" },
];

/** In person, in Lagos, with a place a rider can be taken to. Online ones and ones that hide the address are left out. */
const CONFERENCES: Listing[] = [
  { id: "trade-shift", name: "Trade Shift by Kwikport", date: "2026-12-10", time: "10:00", venue: "Watercress Hotels & Events", area: "Allen, Ikeja", price: "Free", image: luma("ru/deb55ded-d6af-4e72-8fb7-08b3d44db10e.jpg"), ticketUrl: "https://lu.ma/h0y6p0wx" },
  { id: "the-unfinished", name: "The Unfinished by GoalPaddy", date: "2026-12-12", time: "10:00", venue: "Cafe One", area: "Adeola Odeku Street, Victoria Island", price: "Free", image: eventbrite("1198969933/3022590897873/1/original.20261201-073742", "w=940&auto=format%2Ccompress&q=75&sharp=10&rect=0%2C0%2C2160%2C1080&s=893808ba03f671d712dba376fce09ab2"), ticketUrl: "https://www.eventbrite.com/e/the-unfinished-by-goalpaddy-closing-the-gap-between-intention-and-action-tickets-2005623884027" },
  { id: "headstart-2027", name: "The Headstart 2027", date: "2026-12-12", time: "10:00", venue: "The Green Arena", area: "Diya Street, Gbagada", price: "Free", image: eventbrite("1197492849/3020626825940/1/original.20261107-152245", "crop=focalpoint&fit=crop&w=940&auto=format%2Ccompress&q=75&sharp=10&fp-x=0.494&fp-y=0.557&s=6992b352ce3f4622b493068d3ed8144a"), ticketUrl: "https://www.eventbrite.com/e/the-headstart-2027-tickets-2004520096569" },
  { id: "ai-real-estate-summit", name: "Africa AI Digital Real Estate Summit", date: "2026-12-14", time: "10:00", venue: "LCCI Conference and Exhibition Centre", area: "Alausa, Ikeja", price: "Free", image: eventbrite("1198477034/196360849146/1/original.20261122-095906", "crop=focalpoint&fit=crop&w=940&auto=format%2Ccompress&q=75&sharp=10&fp-x=0.5&fp-y=0.5&s=5921fc5d1e764214f7a6acaeb7fafc4d"), ticketUrl: "https://www.eventbrite.com/e/africa-ai-digital-real-estate-summit-tickets-2005211195665" },
  { id: "oncoexpo", name: "OncoExpo 2026", date: "2026-12-18", time: "09:00", venue: "Old Great Hall, College of Medicine, University of Lagos", area: "Idi-Araba", price: "Free", image: eventbrite("1198512710/3022079012584/1/original.20261123-054637", "crop=focalpoint&fit=crop&w=940&auto=format%2Ccompress&q=75&sharp=10&fp-x=0.5&fp-y=0.5&s=c2ce22a4c5088689cb85a5a3000cdf0b"), ticketUrl: "https://www.eventbrite.com/e/oncoexpo-2026-tickets-2005243395977" },
  { id: "optimized-existence", name: "Optimized Existence: The Gathering", date: "2026-12-19", time: "09:00", venue: "17 Amara Olu Street", area: "Ikeja", image: eventbrite("1196945912/3016329579315/1/original.20261030-175606", "crop=focalpoint&fit=crop&w=940&auto=format%2Ccompress&q=75&sharp=10&fp-x=0.5&fp-y=0.067&s=94aba3c6c8ffcda035eccfe376da8cba"), ticketUrl: "https://www.eventbrite.com/e/optimized-existence-the-gathering-registration-2002833522982" },
];

export const EVENTS: ListedEvent[] = [
  ...PARTIES.map((event): ListedEvent => ({ ...event, kind: "party" })),
  ...CONFERENCES.map((event): ListedEvent => ({ ...event, kind: "conference" })),
];

/** Lagos is an hour ahead of UTC all year. */
const lagos = (date: string, time: string) => Date.parse(`${date}T${time}:00+01:00`);

/** An event is listed until 6 the next morning: the parties run past midnight. */
export const stillOn = (event: ListedEvent, now: number) => now < lagos(event.date, "06:00") + 86_400_000;

/** What is still to come, the soonest first; on one day, the earlier start first and one without a time last. */
export const upcomingEvents = (now: number, events: ListedEvent[] = EVENTS) =>
  events.filter((event) => stillOn(event, now)).sort((a, b) => lagos(a.date, a.time ?? "23:59") - lagos(b.date, b.time ?? "23:59"));

/** Is it December in Lagos. */
export const isDecember = (now: number) => new Intl.DateTimeFormat("en-GB", { month: "numeric", timeZone: "Africa/Lagos" }).format(now) === "12";

/**
 * What the events worker keeps (Wheelers-Backend, apps/api-gateway/src/events): once a day it reads the ticket sites
 * it is allowed to read, Nairabox and Tivavo. `events` are those on the page; `off` are ticket links taken down,
 * cancelled, or that the team said no to.
 */
export type LiveEvent = {
  id: string;
  kind: EventKind;
  name: string;
  date: string;
  time: string;
  venue: string;
  area: string;
  /** "From ₦35,000", "Free"; null when the site gives none. */
  price: string | null;
  priceNgn: number | null;
  soldOut: boolean;
  image: string | null;
  ticketUrl: string;
};
export type LiveEvents = { events: LiveEvent[]; off: string[] };

/** The figure in a price as written here: "From ₦35,000" is 35000, "Free before 5:30 PM" is 0. */
const amountOf = (price: string) => {
  if (/^free/i.test(price)) return 0;
  const naira = /₦\s*([\d,]+)/.exec(price);
  return naira ? Number(naira[1].replaceAll(",", "")) : null;
};

/** The words written here stay ("Free before 5:30 PM") while the site's figure agrees with them. */
function priceNow(written: string | undefined, live: LiveEvent) {
  if (live.price === null || live.priceNgn === null) return written;
  if (!written) return live.price;
  const was = amountOf(written);
  return was === null || was === live.priceNgn ? written : live.price;
}

/**
 * The list written here, kept true by the worker. One the worker also follows (the same ticket link) keeps its words
 * and poster from here and takes its day, time, price and sold-out from the ticket site; one taken down, cancelled
 * or refused leaves; one the team said yes to on Telegram joins. Events from sites the worker may not read (DOT TIX,
 * Cene, Eventbrite, Luma) stay exactly as written. With nothing from the worker, the list is as written.
 */
export function withLive(listed: ListedEvent[], live: LiveEvents | null): ListedEvent[] {
  if (!live) return listed;
  const followed = new Map(live.events.map((event) => [event.ticketUrl, event]));
  const off = new Set(live.off);
  const written = new Set(listed.map((event) => event.ticketUrl));
  const kept = listed
    .filter((event) => !off.has(event.ticketUrl))
    .map((event): ListedEvent => {
      const now = followed.get(event.ticketUrl);
      if (!now) return event;
      const price = priceNow(event.price, now);
      return { ...event, date: now.date, time: now.time, soldOut: now.soldOut, ...(price ? { price } : {}) };
    });
  const joined = live.events
    .filter((event) => !written.has(event.ticketUrl) && !off.has(event.ticketUrl))
    .map((event): ListedEvent => ({
      id: event.id, kind: event.kind, name: event.name, date: event.date, time: event.time, venue: event.venue, area: event.area,
      soldOut: event.soldOut, ticketUrl: event.ticketUrl, ...(event.price ? { price: event.price } : {}), ...(event.image ? { image: event.image } : {}),
    }));
  return [...kept, ...joined];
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

/** "From ₦35,000" as a small From and the figure; "Free" and the rest as they are. */
export function eventPrice(price: string) {
  const from = /^From\s+(.+)$/.exec(price);
  return from ? { lead: "From", amount: from[1] } : { lead: "", amount: price };
}

/** Book a ride: our WhatsApp chat opens with the venue already written. */
export const rideUrl = (event: ListedEvent) =>
  `${WHATSAPP_URL}?text=${encodeURIComponent(`Hi Wheelers, I need a ride to ${event.venue}, ${event.area}.`)}`;
