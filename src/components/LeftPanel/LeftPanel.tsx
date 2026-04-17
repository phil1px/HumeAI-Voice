'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { type PanelState, type ProjectId } from '@/lib/panels/panelTypes';
import { IdlePanel } from './IdlePanel';
import { WorkPanel } from './WorkPanel';
import { DetailPanel } from './DetailPanel';
import { ResumePanel } from './ResumePanel';
import { ContactPanel } from './ContactPanel';

interface LeftPanelProps {
  panelState: PanelState;
  activeProject: ProjectId | null;
  tealFlash: boolean;
  onPanelSwitch: (state: PanelState, projectId?: ProjectId) => void;
  onOpenCaseStudy: (slug: string, title: string) => void;
}

const EASE_QUART: [number, number, number, number] = [0.16, 1, 0.3, 1];

// Standard y-fade for most transitions
const panelVariants = {
  hidden: { opacity: 0, y: 5 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.25, ease: EASE_QUART },
  },
  exit: {
    opacity: 0,
    y: 3,
    transition: { duration: 0.15, ease: 'easeIn' as const },
  },
};

// Horizontal slide for work↔detail transitions
const detailEnter = {
  hidden: { opacity: 0, x: 12 },
  visible: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.32, ease: EASE_QUART },
  },
  exit: {
    opacity: 0,
    x: -8,
    transition: { duration: 0.15 },
  },
};

export function LeftPanel({
  panelState,
  activeProject,
  tealFlash,
  onPanelSwitch,
  onOpenCaseStudy,
}: LeftPanelProps) {
  const isDetailTransition =
    panelState === 'detail' || panelState === 'work';
  const variants = isDetailTransition ? detailEnter : panelVariants;

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        background: '#080808',
        overflow: 'hidden',
      }}
    >
      {/* Teal flash overlay */}
      <motion.div
        animate={{ opacity: tealFlash ? 1 : 0 }}
        transition={{ duration: tealFlash ? 0.1 : 0.32 }}
        style={{
          position: 'absolute',
          inset: 0,
          background: 'rgba(46,207,168,0.055)',
          pointerEvents: 'none',
          zIndex: 10,
        }}
      />

      {/* Panel content */}
      <AnimatePresence mode="wait">
        <motion.div
          key={panelState === 'detail' ? `detail-${activeProject}` : panelState}
          variants={variants}
          initial="hidden"
          animate="visible"
          exit="exit"
          style={{ width: '100%', height: '100%' }}
        >
          {panelState === 'idle' && <IdlePanel />}

          {panelState === 'work' && (
            <WorkPanel
              onSelectProject={(id) => onPanelSwitch('detail', id)}
            />
          )}

          {panelState === 'detail' && activeProject && (
            <DetailPanel
              projectId={activeProject}
              onBack={() => onPanelSwitch('work')}
              onNavigate={(id) => onPanelSwitch('detail', id)}
              onOpenCaseStudy={onOpenCaseStudy}
            />
          )}

          {panelState === 'resume' && <ResumePanel />}

          {panelState === 'contact' && <ContactPanel />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
