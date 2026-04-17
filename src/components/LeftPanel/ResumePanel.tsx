'use client';

const EXPERIENCE = [
  { company: 'Givebutter', period: '2026→', role: 'Staff Product Designer' },
  { company: 'Transient Labs', period: '2023–25', role: 'Head of Product & Design' },
  { company: 'UnitedMasters', period: '2021–23', role: 'Sr. Product Designer' },
  { company: 'Life.Church', period: '2018–21', role: 'Staff Product Designer' },
];

export function ResumePanel() {
  return (
    <div className="flex flex-col h-full px-10 py-10 gap-6">
      {/* Experience */}
      <div className="flex flex-col gap-3">
        <p
          style={{
            fontSize: 9,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            color: '#2ecfa8',
            marginBottom: 4,
          }}
        >
          Experience
        </p>
        {EXPERIENCE.map(({ company, period, role }) => (
          <div
            key={company}
            style={{
              background: 'rgba(255,255,255,0.03)',
              border: '0.5px solid rgba(255,255,255,0.08)',
              borderRadius: 6,
              padding: '10px 12px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
            }}
          >
            <div>
              <p style={{ fontSize: 12, fontWeight: 500, color: '#ffffff', marginBottom: 2 }}>
                {company}
              </p>
              <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.42)' }}>{role}</p>
            </div>
            <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.25)', whiteSpace: 'nowrap' }}>
              {period}
            </span>
          </div>
        ))}
      </div>

      {/* Craft note */}
      <div
        style={{
          background: 'rgba(255,255,255,0.03)',
          border: '0.5px solid rgba(255,255,255,0.08)',
          borderRadius: 6,
          padding: '10px 12px',
        }}
      >
        <p
          style={{
            fontSize: 9,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            color: '#2ecfa8',
            marginBottom: 6,
          }}
        >
          Craft
        </p>
        <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.42)', lineHeight: 1.6 }}>
          ~20 years design practice · Music / film / Web3 cross-discipline roots
        </p>
      </div>

      {/* Download */}
      <a
        href="/clint-mcmanaman-cv-2025.pdf"
        download
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          padding: '10px 16px',
          background: 'rgba(255,255,255,0.06)',
          border: '0.5px solid rgba(255,255,255,0.14)',
          borderRadius: 6,
          fontSize: 12,
          color: '#ffffff',
          textDecoration: 'none',
          transition: 'background 0.15s ease',
          alignSelf: 'flex-start',
        }}
        onMouseEnter={(e) =>
          ((e.currentTarget as HTMLAnchorElement).style.background = 'rgba(255,255,255,0.10)')
        }
        onMouseLeave={(e) =>
          ((e.currentTarget as HTMLAnchorElement).style.background = 'rgba(255,255,255,0.06)')
        }
      >
        ↓ Download full résumé (PDF)
      </a>
    </div>
  );
}
