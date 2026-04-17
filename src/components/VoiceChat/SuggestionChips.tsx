'use client';

import type { PanelState } from '@/lib/panels/panelTypes';

interface SuggestionChipsProps {
  onSelect: (text: string) => void;
  onPanelSwitch: (state: PanelState) => void;
}

const CHIPS: { label: string; panel?: PanelState; message: string }[] = [
  { label: 'Show me your work', panel: 'work', message: 'Show me your work' },
  { label: 'See résumé', panel: 'resume', message: 'See résumé' },
  { label: 'Get in touch', panel: 'contact', message: 'Get in touch' },
  { label: 'About you', message: 'Tell me about yourself' },
];

export function SuggestionChips({ onSelect, onPanelSwitch }: SuggestionChipsProps) {
  return (
    <div className="flex flex-wrap justify-center gap-2 max-w-lg px-4 animate-fade-in">
      {CHIPS.map(({ label, panel, message }) => (
        <button
          key={label}
          onClick={() => {
            if (panel) onPanelSwitch(panel);
            onSelect(message);
          }}
          className="px-4 py-2 text-xs rounded-full chip-btn"
        >
          {label}
        </button>
      ))}
    </div>
  );
}
