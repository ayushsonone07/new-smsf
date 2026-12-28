export function AvailableSoonPage() {
  return (
    <div className="hpage-coming-soon" role="status">
      <svg
        className="hpage-coming-soon__illustration"
        viewBox="0 0 240 180"
        role="img"
        aria-label="Page under construction"
      >
        <circle cx="120" cy="90" r="76" fill="#e8efff" />
        <path d="M53 131h134" fill="none" stroke="#b9c8e8" strokeLinecap="round" strokeWidth="5" />
        <rect x="74" y="51" width="92" height="69" rx="10" fill="#fff" stroke="var(--color-blue-600)" strokeWidth="5" />
        <path d="M95 120h50l8 12H87l8-12Z" fill="var(--color-blue-600)" />
        <path d="m104 78 12 12-12 12M122 102h19" fill="none" stroke="var(--color-blue-400)" strokeLinecap="round" strokeLinejoin="round" strokeWidth="7" />
        <circle cx="177" cy="50" r="20" fill="var(--color-blue-400)" />
        <path d="m168 50 6 6 12-13" fill="none" stroke="var(--color-blue-950)" strokeLinecap="round" strokeLinejoin="round" strokeWidth="5" />
      </svg>

      <h2>This page will be available soon</h2>
      <p>We’re currently working on this page.</p>
    </div>
  )
}
