'use client';

const CHIPS = [
  'Conversion design',
  'Design systems',
  '0→1',
  'Nonprofits',
  'Web3',
  '~20 years',
];

export function IdlePanel() {
  return (
    <div className="flex flex-col justify-center h-full px-10 py-10 gap-6">
      {/* Name + role */}
      <div className="flex flex-col gap-1">
        <h1
          style={{
            fontSize: 22,
            fontWeight: 500,
            color: '#ffffff',
            lineHeight: 1.2,
            letterSpacing: '-0.01em',
          }}
        >
          Clint McManaman
        </h1>
        <p
          style={{
            fontSize: 12,
            color: 'rgba(255,255,255,0.42)',
            fontWeight: 400,
          }}
        >
          Staff Product Designer · Growth &amp; Acquisition
        </p>
      </div>

      {/* Chips */}
      <div className="flex flex-wrap gap-2">
        {CHIPS.map((chip) => (
          <span
            key={chip}
            style={{
              fontSize: 10,
              color: 'rgba(255,255,255,0.42)',
              background: 'rgba(255,255,255,0.04)',
              border: '0.5px solid rgba(255,255,255,0.10)',
              borderRadius: 4,
              padding: '3px 8px',
              letterSpacing: '0.02em',
            }}
          >
            {chip}
          </span>
        ))}
      </div>

      {/* Hint text */}
      <p
        style={{
          fontSize: 11,
          color: 'rgba(255,255,255,0.25)',
          lineHeight: 1.6,
          maxWidth: 340,
        }}
      >
        Try asking about my work, requesting my résumé, or asking how to get in
        touch.
      </p>
    </div>
  );
}
