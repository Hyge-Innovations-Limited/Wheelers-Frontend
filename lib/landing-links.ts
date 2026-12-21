export const APP_STORE_URL =
  "https://apps.apple.com/ng/app/wheelers-driver/id6802810113";

/** The App Store app itself (iPhone only): what a page may ask iOS to open; a web link to the store only opens on a tap. */
export const APP_STORE_APP_URL = "itms-apps://apps.apple.com/app/id6802810113";

export const PLAY_STORE_URL =
  "https://play.google.com/store/apps/details?id=com.timmy133.wheelers.driver";

/**
 * Android: opens the Wheelers app when it is installed, else Google Play (Chrome follows the fallback itself).
 * The app's own link with no path lands on its start screen, which sends each person on as usual.
 */
export const ANDROID_OPEN_APP_URL =
  `intent://#Intent;scheme=wheelersdriver;package=com.timmy133.wheelers.driver;S.browser_fallback_url=${encodeURIComponent(PLAY_STORE_URL)};end`;

// Set NEXT_PUBLIC_WHATSAPP_NUMBER (digits only, with country code) to point
// the "Ride on WhatsApp" buttons at the live Wheelers business number.
const WHATSAPP_NUMBER =
  process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.replace(/\D/g, "") || "2348141979106";

export const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}`;

// Where Wheelers lives online.
export const SOCIAL_LINKS = [
  { name: "TikTok", icon: "tiktok", href: "https://www.tiktok.com/@_wheelersng" },
  { name: "Instagram", icon: "instagram", href: "https://instagram.com/_wheelersng" },
  { name: "X", icon: "x", href: "https://x.com/_wheelers" },
  { name: "Facebook", icon: "facebook", href: "https://web.facebook.com/profile.php?id=61595398261535" },
] as const;

// The riders' and drivers' community, on WhatsApp.
export const COMMUNITY_URL = "https://chat.whatsapp.com/H4EzW4IUm6N2BhdbQfBveA";

// The company behind Wheelers.
export const HYGE_URL = "https://hygeinnovations.xyz/";
