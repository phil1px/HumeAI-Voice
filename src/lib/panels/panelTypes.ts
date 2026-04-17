export type PanelState = 'idle' | 'work' | 'detail' | 'resume' | 'contact';
export type ProjectId = 'gb' | 'tl' | 'um' | 'vs';

export interface TranscriptContent {
  hi: string;
  tl: string;
}

export interface ProjectData {
  company: string;
  year: string;
  title: string;
  badge: string;
  role: string;
  focus: string;
  accent: string;
  overview: string;
  highlights: string[];
  tags: string[];
  caseStudySlug?: string; // existing slug for "Full case study" link
}

export const PROJECT_IDS: ProjectId[] = ['gb', 'tl', 'um', 'vs'];

export const PROJECT_DATA: Record<ProjectId, ProjectData> = {
  gb: {
    company: 'Givebutter',
    year: '2026',
    title: 'Growth & Acquisition',
    badge: 'Staff PD',
    role: 'Staff Product Designer',
    focus: 'Conversion, acquisition',
    accent: '#ff5a3c',
    overview:
      'Leading acquisition design at Givebutter — improving conversion across the product ecosystem and anchoring work to the 2026 PDE Themes framework.',
    highlights: ['conversion across the product ecosystem'],
    tags: ['Delightful tools', 'System of record', 'AI / Magic', 'Default platform'],
    caseStudySlug: undefined,
  },
  tl: {
    company: 'Transient Labs',
    year: '2023–2025',
    title: 'Juno / DAE',
    badge: 'Head of Product',
    role: 'Head of Product & Strategy',
    focus: 'Generative art tooling',
    accent: '#2ecfa8',
    overview:
      'Led the Dynamic Art Engine — later rebranded Juno — through closed beta, user testing, and go-to-market strategy. Conducted demo sessions with artists including Efdot and Joelle LB.',
    highlights: ['closed beta, user testing, and go-to-market strategy'],
    tags: ['DAE / Juno', 'Artist tools', 'Freemium model', 'Web3'],
    caseStudySlug: 'transient-labs-the-lab',
  },
  um: {
    company: 'UnitedMasters',
    year: '2021–2023',
    title: 'Artist Dashboards',
    badge: 'Product Designer',
    role: 'Product Designer',
    focus: 'Artist-facing UX',
    accent: '#9370db',
    overview:
      'Designed artist-facing dashboards and wallet experiences — helping independent musicians understand and control their catalog and distribution.',
    highlights: ['helping independent musicians understand and control their catalog'],
    tags: ['Dashboard design', 'Wallet UX', 'Music tech'],
    caseStudySlug: 'united-masters-wallet',
  },
  vs: {
    company: 'Side project',
    year: '2026',
    title: 'VaultShelf',
    badge: 'Creator',
    role: 'Designer & developer',
    focus: 'Physical media cataloging',
    accent: '#6495ed',
    overview:
      'A React Native app for cataloging physical media (VHS, DVDs, Blu-rays) with 3D virtual shelf, Cover Flow browsing, barcode scanning, TMDB metadata, and loan tracking.',
    highlights: ['3D virtual shelf, Cover Flow browsing, barcode scanning'],
    tags: ['React Native', 'Expo', 'Supabase', 'TMDB', 'Barcode scan'],
    caseStudySlug: undefined,
  },
};

export const PANEL_TRANSCRIPTS: Record<PanelState, TranscriptContent> = {
  idle: {
    hi: "Hey — I'm Clint.",
    tl: 'Ask me anything about my career, my work, or how to reach me.',
  },
  work: {
    hi: 'Sure thing.',
    tl: "Here's a selection of my work — tap any card to go deeper.",
  },
  detail: {
    hi: "That one's close to my heart.",
    tl: 'Want me to walk you through the thinking, or show you another project?',
  },
  resume: {
    hi: 'Of course.',
    tl: "Here's a quick look at where I've been. Download the full PDF below.",
  },
  contact: {
    hi: 'Happy to connect.',
    tl: "Here's the best ways to reach me — email is fastest.",
  },
};

/** Map existing case study slugs → projectId */
export const SLUG_TO_PROJECT_ID: Record<string, ProjectId> = {
  'transient-labs-the-lab': 'tl',
  'united-masters-wallet': 'um',
  'united-masters-subscriptions': 'um',
};
