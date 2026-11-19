export function BrandMark({ size = 34 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" fill="none">
    <rect width="48" height="48" rx="13" fill="#7664ec"/>
    <circle cx="24" cy="24" r="14" stroke="white" strokeOpacity=".42" strokeWidth="1.4"/>
    <circle cx="24" cy="24" r="8" stroke="white" strokeOpacity=".7" strokeWidth="1.4"/>
    <path d="M24 24 36 12" stroke="white" strokeWidth="2.6" strokeLinecap="round"/>
    <circle cx="24" cy="24" r="2.7" fill="white"/><circle cx="34" cy="14" r="3" fill="#caffea"/>
  </svg>;
}
