import Link from "next/link";
import Footer from "@/components/layout/Footer";
import Navbar from "@/components/layout/Navbar";

/** The full Referral Programme Terms (Google Doc), linked from both short pages. */
export const FULL_REFERRAL_TERMS_URL =
  "https://docs.google.com/document/d/1pjlkJzoqGbXBFZwP0pN8eDxTh_FqVrAvEzxAHOjZP_k/edit";

/**
 * A short referral terms page (Timi, 14 Dec 2026): what the app and WhatsApp
 * link to from their one line. Seven numbered lines, then the full terms.
 */
export function ReferralTermsPage({ eyebrow, title, lines }: { eyebrow: string; title: string; lines: string[] }) {
  return (
    <main className="page-shell privacy-page">
      <Navbar />

      <section className="privacy-hero">
        <div className="hero-grid-bg" />
        <div className="privacy-hero-inner">
          <div className="section-eyebrow">{eyebrow}</div>
          <h1 className="privacy-title clash-display">{title}</h1>
        </div>
      </section>

      <section className="privacy-content referral-terms" aria-label={`${title}: the rules`}>
        <div className="privacy-policy-stack">
          <article className="privacy-policy-card">
            <ol className="referral-terms-list">
              {lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ol>
          </article>
          <article className="privacy-policy-card privacy-contact-card">
            <p>
              Full terms:{" "}
              <a href={FULL_REFERRAL_TERMS_URL} rel="noopener noreferrer" target="_blank">
                Referral Programme Terms
              </a>
            </p>
            <p>
              <Link href="/terms">Terms of Service</Link>
            </p>
          </article>
        </div>
      </section>

      <Footer />
    </main>
  );
}
