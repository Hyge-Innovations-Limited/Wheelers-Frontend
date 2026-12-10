import { APP_STORE_URL, PLAY_STORE_URL } from "@/lib/landing-links";
import { AppleIcon, PlayIcon } from "./icons";

/**
 * `sameTab`: open the store in this tab. Inside WhatsApp's or Instagram's own browser a new tab is a blank page, and
 * only a tap in the same tab hands the link to the App Store or Play Store app (/download uses it).
 */
export default function StoreBadges({ small = false, sameTab = false, only }: { small?: boolean; sameTab?: boolean; only?: "app-store" | "play-store" }) {
  const cls = small ? "wh-store wh-store--sm" : "wh-store";
  const newTab = sameTab ? {} : { target: "_blank", rel: "noopener noreferrer" };
  const icon = small ? 24 : 26;

  return (
    <div className="wh-store-row">
      {only !== "play-store" && <a
        href={APP_STORE_URL}
        className={cls}
        {...newTab}
        aria-label="Download Wheelers on the App Store"
      >
        <AppleIcon size={icon} />
        <span className="wh-store-text">
          <small>Download on the</small>
          <strong>App Store</strong>
        </span>
      </a>}
      {only !== "app-store" && <a
        href={PLAY_STORE_URL}
        className={cls}
        {...newTab}
        aria-label="Get Wheelers on Google Play"
      >
        <PlayIcon size={small ? 22 : 24} />
        <span className="wh-store-text">
          <small>Get it on</small>
          <strong>Google Play</strong>
        </span>
      </a>}
    </div>
  );
}
