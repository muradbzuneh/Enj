/**
 * Shared Story styling presets, quick reactions, and time formatting helpers.
 */

export interface StoryBackgroundPreset {
  id: string;
  label: string;
  gradient: string;
  swatchStyle: string;
}

export const STORY_BACKGROUNDS: StoryBackgroundPreset[] = [
  {
    id: 'slate',
    label: 'Obsidian Slate',
    gradient: 'from-[#0f172a] via-[#1e293b] to-[#090d16]',
    swatchStyle: 'linear-gradient(135deg, #0f172a 0%, #334155 100%)',
  },
  {
    id: 'brand',
    label: 'Coral Ember',
    gradient: 'from-[#FF3366] via-[#f43f5e] to-[#FFAA00]',
    swatchStyle: 'linear-gradient(135deg, #FF3366 0%, #FFAA00 100%)',
  },
  {
    id: 'indigo',
    label: 'Midnight Indigo',
    gradient: 'from-[#1e1b4b] via-[#312e81] to-[#0f172a]',
    swatchStyle: 'linear-gradient(135deg, #312e81 0%, #1e1b4b 100%)',
  },
  {
    id: 'ocean',
    label: 'Deep Pacific',
    gradient: 'from-[#0c4a6e] via-[#0369a1] to-[#0f172a]',
    swatchStyle: 'linear-gradient(135deg, #0284c7 0%, #0f172a 100%)',
  },
  {
    id: 'teal',
    label: 'Forest Teal',
    gradient: 'from-[#064e3b] via-[#0f766e] to-[#042f2e]',
    swatchStyle: 'linear-gradient(135deg, #0f766e 0%, #042f2e 100%)',
  },
  {
    id: 'plum',
    label: 'Royal Plum',
    gradient: 'from-[#4c1d95] via-[#7e22ce] to-[#3b0764]',
    swatchStyle: 'linear-gradient(135deg, #7e22ce 0%, #3b0764 100%)',
  },
  {
    id: 'crimson',
    label: 'Ruby Wine',
    gradient: 'from-[#881337] via-[#be123c] to-[#4c0519]',
    swatchStyle: 'linear-gradient(135deg, #e11d48 0%, #4c0519 100%)',
  },
  {
    id: 'carbon',
    label: 'Carbon Dark',
    gradient: 'from-[#18181b] via-[#27272a] to-[#09090b]',
    swatchStyle: 'linear-gradient(135deg, #3f3f46 0%, #09090b 100%)',
  },
];

export const STORY_MOOD_EMOJIS = ['🔥', '❤️', '😂', '😮', '🎧', '☕', '⚡', '🙌'];

export const QUICK_REACTIONS = ['❤️', '🔥', '😂', '😮', '👏'];

export function formatStoryTime(dateString?: string): string {
  if (!dateString) return '';
  const diffMs = Date.now() - new Date(dateString).getTime();
  if (Number.isNaN(diffMs) || diffMs < 60_000) return 'Just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}
