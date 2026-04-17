'use client';

import { PROJECT_DATA, PROJECT_IDS, type ProjectId } from '@/lib/panels/panelTypes';

interface WorkPanelProps {
  onSelectProject: (id: ProjectId) => void;
}

export function WorkPanel({ onSelectProject }: WorkPanelProps) {
  return (
    <div className="flex flex-col h-full px-10 py-10 gap-6">
      {/* Intro */}
      <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.42)', lineHeight: 1.6 }}>
        Here&apos;s a selection of things I&apos;ve worked on — tap any to go deeper.
      </p>

      {/* 2×2 grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 8,
          flex: 1,
          alignContent: 'start',
        }}
      >
        {PROJECT_IDS.map((id) => {
          const p = PROJECT_DATA[id];
          return (
            <button
              key={id}
              onClick={() => onSelectProject(id)}
              style={{
                background: 'rgba(255,255,255,0.03)',
                border: '0.5px solid rgba(255,255,255,0.08)',
                borderRadius: 7,
                padding: 0,
                overflow: 'hidden',
                textAlign: 'left',
                cursor: 'pointer',
                transition: 'border-color 0.15s ease, background 0.15s ease',
              }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLButtonElement).style.borderColor = `${p.accent}55`;
                (e.currentTarget as HTMLButtonElement).style.background = 'rgba(255,255,255,0.055)';
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgba(255,255,255,0.08)';
                (e.currentTarget as HTMLButtonElement).style.background = 'rgba(255,255,255,0.03)';
              }}
            >
              {/* Colored accent bar */}
              <div
                style={{
                  height: 4,
                  background: p.accent,
                  opacity: 0.85,
                }}
              />
              {/* Content */}
              <div style={{ padding: '10px 12px 12px' }}>
                <p
                  style={{
                    fontSize: 13,
                    fontWeight: 500,
                    color: '#ffffff',
                    lineHeight: 1.3,
                    marginBottom: 4,
                  }}
                >
                  {p.title}
                </p>
                <p style={{ fontSize: 10, color: 'rgba(255,255,255,0.42)' }}>
                  {p.company} · {p.year}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
