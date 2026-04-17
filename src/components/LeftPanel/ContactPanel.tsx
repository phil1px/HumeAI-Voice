'use client';

const CONTACT_ROWS = [
  { label: 'Portfolio', value: 'mcmn.mn', href: 'https://mcmn.mn' },
  { label: 'LinkedIn', value: '/in/clintmcmanaman', href: 'https://www.linkedin.com/in/clint-mcmanaman/' },
  { label: 'Email', value: 'elclinto@gmail.com', href: 'mailto:elclinto@gmail.com' },
  { label: 'Location', value: 'Midwest, US', href: null },
];

export function ContactPanel() {
  return (
    <div className="flex flex-col h-full px-10 py-10 gap-6">
      {/* Rows */}
      <div className="flex flex-col gap-2">
        {CONTACT_ROWS.map(({ label, value, href }) => (
          <div
            key={label}
            style={{
              background: 'rgba(255,255,255,0.03)',
              border: '0.5px solid rgba(255,255,255,0.08)',
              borderRadius: 6,
              padding: '10px 14px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span
              style={{
                fontSize: 9,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                color: '#2ecfa8',
              }}
            >
              {label}
            </span>
            {href ? (
              <a
                href={href}
                target={href.startsWith('mailto') ? undefined : '_blank'}
                rel="noopener noreferrer"
                style={{
                  fontSize: 12,
                  color: 'rgba(255,255,255,0.72)',
                  textDecoration: 'none',
                  transition: 'color 0.15s ease',
                }}
                onMouseEnter={(e) =>
                  ((e.currentTarget as HTMLAnchorElement).style.color = '#ffffff')
                }
                onMouseLeave={(e) =>
                  ((e.currentTarget as HTMLAnchorElement).style.color = 'rgba(255,255,255,0.72)')
                }
              >
                {value}
              </a>
            ) : (
              <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.42)' }}>{value}</span>
            )}
          </div>
        ))}
      </div>

      {/* Recruiter note */}
      <p
        style={{
          fontSize: 11,
          color: 'rgba(255,255,255,0.25)',
          lineHeight: 1.6,
          maxWidth: 340,
          borderLeft: '2px solid rgba(255,255,255,0.08)',
          paddingLeft: 12,
        }}
      >
        I respond fastest to email. If you&apos;re a recruiter, mentioning the role and
        company upfront helps a lot.
      </p>
    </div>
  );
}
