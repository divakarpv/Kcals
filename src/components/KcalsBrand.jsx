export function KcalsLeafIcon({ size = 24 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0, display: 'block' }}
    >
      <path
        d="M30 6C17.5 6 7 15.2 6.2 28.4C6.1 29.4 6.9 30.2 7.9 30.1C21.1 29.3 30 18.8 30 6Z"
        fill="var(--brand-leaf-fill, #237A4D)"
      />
      <path
        d="M14 11.5V25M14 19L22.2 12.8M16.8 17.1L23 24.5"
        stroke="var(--brand-leaf-k, #203028)"
        strokeWidth="2.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function KcalsBrand({ size = 24, showWordmark = true, compact = false }) {
  return (
    <span className="kcals-brand" style={{ display: 'inline-flex', alignItems: 'center', gap: compact ? 6 : 8 }}>
      <KcalsLeafIcon size={size} />
      {showWordmark && (
        <span
          style={{
            fontFamily: "'Outfit', sans-serif",
            fontWeight: 800,
            fontSize: compact ? 17 : 20,
            letterSpacing: '-0.02em',
            color: 'var(--text-primary)',
            lineHeight: 1,
          }}
        >
          Kcals
        </span>
      )}
    </span>
  );
}
