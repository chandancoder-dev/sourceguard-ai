import {
  Archive,
  Bot,
  FileSearch,
  LayoutDashboard,
  ScrollText,
  ShieldCheck,
} from 'lucide-react'

export const NAV_ITEMS = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    path: '/dashboard',
    icon: LayoutDashboard,
    breadcrumb: ['Overview', 'Dashboard'],
    moduleLabel: 'Planned — Module 2',
    description:
      'System overview for archive health, active consent status, cache integrity, and recent audit activity.',
  },
  {
    key: 'archive',
    label: 'Museum Archive',
    path: '/archive',
    icon: Archive,
    breadcrumb: ['Workspace', 'Museum Archive'],
    moduleLabel: 'Planned — Module 2',
    description:
      'Browse original oral-history records, independent public documents, and derived museum assets.',
  },
  {
    key: 'sources',
    label: 'Source Explorer',
    path: '/sources',
    icon: FileSearch,
    breadcrumb: ['Workspace', 'Source Explorer'],
    moduleLabel: 'Planned — Module 3',
    description:
      'Inspect multi-level provenance graphs, source lineage paths, and mixed-source dependencies.',
  },
  {
    key: 'consent',
    label: 'Consent Management',
    path: '/consent',
    icon: ShieldCheck,
    breadcrumb: ['Governance', 'Consent Management'],
    moduleLabel: 'Planned — Module 4',
    description:
      'Manage versioned subject permissions, partial public withdrawal, and audience access evaluations.',
  },
  {
    key: 'assistant',
    label: 'AI Assistant',
    path: '/assistant',
    icon: Bot,
    breadcrumb: ['Workspace', 'AI Assistant'],
    moduleLabel: 'Planned — Module 5',
    description:
      'Ask grounded questions across audience-isolated sessions with live permission checks and citations.',
  },
  {
    key: 'audit',
    label: 'Audit Logs',
    path: '/audit',
    icon: ScrollText,
    breadcrumb: ['Governance', 'Audit Logs'],
    moduleLabel: 'Planned — Module 6',
    description:
      'Review immutable consent changes, retrieval decisions, cache invalidations, and access history.',
  },
]

export const NAV_BY_PATH = Object.fromEntries(
  NAV_ITEMS.map((item) => [item.path, item]),
)
