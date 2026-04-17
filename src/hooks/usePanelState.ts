'use client';

import { useState, useCallback, useRef } from 'react';
import {
  type PanelState,
  type ProjectId,
  type TranscriptContent,
  PANEL_TRANSCRIPTS,
} from '@/lib/panels/panelTypes';

interface PanelStateReturn {
  panelState: PanelState;
  activeProject: ProjectId | null;
  transcript: TranscriptContent;
  dotsActive: boolean;
  tealFlash: boolean;
  switchPanel: (next: PanelState, projectId?: ProjectId) => void;
}

export function usePanelState(): PanelStateReturn {
  const [panelState, setPanelState] = useState<PanelState>('idle');
  const [activeProject, setActiveProject] = useState<ProjectId | null>(null);
  const [transcript, setTranscript] = useState<TranscriptContent>(
    PANEL_TRANSCRIPTS.idle
  );
  const [dotsActive, setDotsActive] = useState(false);
  const [tealFlash, setTealFlash] = useState(false);
  const switchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const switchPanel = useCallback((next: PanelState, projectId?: ProjectId) => {
    // Clear any in-flight timers
    if (switchTimeoutRef.current) clearTimeout(switchTimeoutRef.current);
    if (flashTimeoutRef.current) clearTimeout(flashTimeoutRef.current);

    // 1. Pulse speaking dots
    setDotsActive(true);

    // 2. Teal flash: fade in immediately, fade out after 420ms
    setTealFlash(true);
    flashTimeoutRef.current = setTimeout(() => setTealFlash(false), 420);

    // 3. After 150ms, switch panel state + transcript + stop dots
    switchTimeoutRef.current = setTimeout(() => {
      setPanelState(next);
      setActiveProject(projectId ?? null);
      setTranscript(PANEL_TRANSCRIPTS[next]);
      setDotsActive(false);
    }, 150);
  }, []);

  return { panelState, activeProject, transcript, dotsActive, tealFlash, switchPanel };
}
