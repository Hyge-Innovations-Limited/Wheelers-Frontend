"use client";

export default function BlogError({ unstable_retry }: { error: Error; unstable_retry: () => void }) {
  return (
    <div className="wb-note">
      <h1 className="wh-h2">This didn&apos;t load</h1>
      <button type="button" className="wh-btn wh-btn-mono wh-btn-dark" onClick={() => unstable_retry()}>Try again</button>
    </div>
  );
}
