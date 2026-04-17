'use client';

import { PROJECT_DATA, PROJECT_IDS, type ProjectId } from '@/lib/panels/panelTypes';

interface DetailPanelProps {
  projectId: ProjectId;
  onBack: () => void;
  onNavigate: (id: ProjectId) => void;
  onOpenCaseStudy: (slug: string, title: string) => void;
}

export function DetailPanel({ projectId, onBack, onNavigate, onOpenCaseStudy }: DetailPanelProps) {
  const p = PROJECT_DATA[projectId];
  const currentIndex = PROJECT_IDS.indexOf(projectId);
  const prevId = PROJECT_IDS[(currentIndex - 1 + PROJECT_IDS.length) % PROJECT_IDS.length];
  const nextId = PROJECT_IDS[(currentIndex + 1) % PROJECT_IDS.length];

  /** Wrap overview text, bolding highlight phrases in teal */
  function renderOverview(text: string, highlights: string[]) {
    if (!highlights.length) return <span>{text}</span>;
    const escaped = highlights.map((h) =>
      h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    );
    const pattern = new RegExp(`(${escaped.join('|')})`, 'gi');
    const parts = text.split(pattern);
    return (
      <>
        {parts.map((part, i) => {
          const isHighlight = highlights.some(
            (h) => h.toLowerCase() === part.toLowerCase()
          );
          return isHighlight ? (
            <strong key={i} style={{ color: '#2ecfa8', fontWeight: 500 }}>
              {part}
            </strong>
          ) : (
            <span key={i}>{part}</span>
          );
        })}
      </>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Back button topbar */}
      <div
        style={{
          padding: '12px 20px',
          borderBottom: '0.5px solid rgba(255,255,255,0.07)',
          display: 'flex',
          alignItems: 'center',
        }}
      >
        <button
          onClick={onBack}
          style={{
            fontSize: 11,
            color: 'rgba(255,255,255,0.42)',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            padding: '2px 0',
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            transition: 'color 0.15s ease',
          }}
          onMouseEnter={(e) =>
            ((e.currentTarget as HTMLButtonElement).style.color = 'rgba(255,255,255,0.85)')
          }
          onMouseLeave={(e) =>
            ((e.currentTarget as HTMLButtonElement).style.color = 'rgba(255,255,255,0.42)')
          }
        >
          ← Work
        </button>
      </div>

      {/* Scrollable detail content */}
      <div className="flex-1 overflow-y-auto" style={{ padding: '0 20px 20px' }}>
        {/* Hero */}
        <div
          style={{
            height: 88,
            background: `linear-gradient(135deg, ${p.accent}22 0%, ${p.accent}08 100%)`,
            borderBottom: `0.5px solid ${p.accent}33`,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-end',
            padding: '0 16px 14px',
            margin: '0 -20px 0',
            position: 'relative',
          }}
        >
          <span
            style={{
              fontSize: 9,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              color: 'rgba(255,255,255,0.42)',
              marginBottom: 6,
            }}
          >
            {p.company} · {p.year}
          </span>
          <span
            style={{ fontSize: 18, fontWeight: 500, color: '#ffffff', lineHeight: 1.2 }}
          >
            {p.title}
          </span>
          {/* Role badge */}
          <span
            style={{
              position: 'absolute',
              top: 14,
              right: 16,
              fontSize: 10,
              color: p.accent,
              background: `${p.accent}18`,
              border: `0.5px solid ${p.accent}44`,
              borderRadius: 4,
              padding: '3px 8px',
            }}
          >
            {p.badge}
          </span>
        </div>

        {/* Meta row */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr 1fr',
            gap: 1,
            margin: '12px 0',
          }}
        >
          {[
            { label: 'Role', value: p.role },
            { label: 'Focus', value: p.focus },
            { label: 'Year', value: p.year },
          ].map(({ label, value }) => (
            <div
              key={label}
              style={{
                background: 'rgba(255,255,255,0.03)',
                border: '0.5px solid rgba(255,255,255,0.08)',
                borderRadius: 5,
                padding: '8px 10px',
              }}
            >
              <p
                style={{
                  fontSize: 9,
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  color: '#2ecfa8',
                  marginBottom: 3,
                }}
              >
                {label}
              </p>
              <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.72)', lineHeight: 1.4 }}>
                {value}
              </p>
            </div>
          ))}
        </div>

        {/* Overview section */}
        <div style={{ marginBottom: 12 }}>
          <p
            style={{
              fontSize: 9,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              color: '#2ecfa8',
              marginBottom: 8,
            }}
          >
            Overview
          </p>
          <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.72)', lineHeight: 1.6 }}>
            {renderOverview(p.overview, p.highlights)}
          </p>
        </div>

        {/* Tags */}
        <div className="flex flex-wrap gap-1.5" style={{ marginBottom: 16 }}>
          {p.tags.map((tag) => (
            <span
              key={tag}
              style={{
                fontSize: 10,
                color: 'rgba(255,255,255,0.42)',
                background: 'rgba(255,255,255,0.04)',
                border: '0.5px solid rgba(255,255,255,0.10)',
                borderRadius: 4,
                padding: '3px 7px',
              }}
            >
              {tag}
            </span>
          ))}
        </div>

        {/* Nav */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTop: '0.5px solid rgba(255,255,255,0.07)',
            paddingTop: 12,
          }}
        >
          <button
            onClick={() => onNavigate(prevId)}
            style={{
              fontSize: 11,
              color: 'rgba(255,255,255,0.42)',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              padding: '4px 0',
              transition: 'color 0.15s ease',
            }}
            onMouseEnter={(e) =>
              ((e.currentTarget as HTMLButtonElement).style.color = 'rgba(255,255,255,0.85)')
            }
            onMouseLeave={(e) =>
              ((e.currentTarget as HTMLButtonElement).style.color = 'rgba(255,255,255,0.42)')
            }
          >
            ← Prev
          </button>

          {p.caseStudySlug ? (
            <button
              onClick={() =>
                onOpenCaseStudy(
                  p.caseStudySlug!,
                  `${p.company} — ${p.title}`
                )
              }
              style={{
                fontSize: 11,
                color: '#2ecfa8',
                background: 'rgba(46,207,168,0.08)',
                border: '0.5px solid rgba(46,207,168,0.25)',
                borderRadius: 4,
                padding: '5px 12px',
                cursor: 'pointer',
                transition: 'background 0.15s ease',
              }}
              onMouseEnter={(e) =>
                ((e.currentTarget as HTMLButtonElement).style.background =
                  'rgba(46,207,168,0.14)')
              }
              onMouseLeave={(e) =>
                ((e.currentTarget as HTMLButtonElement).style.background =
                  'rgba(46,207,168,0.08)')
              }
            >
              Full case study ↗
            </button>
          ) : (
            <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.18)' }}>
              Case study coming soon
            </span>
          )}

          <button
            onClick={() => onNavigate(nextId)}
            style={{
              fontSize: 11,
              color: 'rgba(255,255,255,0.42)',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              padding: '4px 0',
              transition: 'color 0.15s ease',
            }}
            onMouseEnter={(e) =>
              ((e.currentTarget as HTMLButtonElement).style.color = 'rgba(255,255,255,0.85)')
            }
            onMouseLeave={(e) =>
              ((e.currentTarget as HTMLButtonElement).style.color = 'rgba(255,255,255,0.42)')
            }
          >
            Next →
          </button>
        </div>
      </div>
    </div>
  );
}
