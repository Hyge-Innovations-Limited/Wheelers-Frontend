/**
 * A driver's label on the referrals pages (Timi, 24 Dec 2026): verified once an admin approved their papers
 * (Driver.kycStatus APPROVED), else not. Riders have none; an older server sends nothing, so nothing shows.
 */
export function DriverTag({ driver }: { driver?: { verified: boolean } | null }) {
  if (!driver) return null;
  return (
    <span className={driver.verified ? "admin-badge green" : "admin-badge gray"} style={{ marginLeft: 6 }}>
      {driver.verified ? "Verified driver" : "Unverified driver"}
    </span>
  );
}
