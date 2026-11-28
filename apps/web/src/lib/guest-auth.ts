export type AuthPromptReason =
  | 'post'
  | 'like'
  | 'comment'
  | 'bookmark'
  | 'follow'
  | 'story'
  | 'story-react'
  | 'message'
  | 'reels-limit'
  | 'sidebar'
  | 'general';

export type SidebarIconKey =
  | 'home'
  | 'reels'
  | 'explore'
  | 'messages'
  | 'saved'
  | 'search'
  | 'settings'
  | 'profile';

export interface SidebarFeatureInfo {
  iconKey?: SidebarIconKey;
  title: string;
  subtitle: string;
  description: string;
  highlights: string[];
  ctaLabel: string;
}

export interface SidebarItemConfig {
  key: string;
  label: string;
  path: string;
  iconKey: SidebarIconKey;
  requiresAuth: boolean;
  exact?: boolean;
  badgeCount?: number;
  feature: SidebarFeatureInfo;
}

export interface SidebarStats {
  totalPosts: number;
  totalReels: number;
  totalCreators: number;
  savedCount: number;
  unreadMessages: number;
}

export interface AuthPromptCopy {
  title: string;
  subtitle: string;
  ctaLabel: string;
}

export const AUTH_PROMPT_COPY: Record<AuthPromptReason, AuthPromptCopy> = {
  post: {
    title: 'Share your first post on Enj.',
    subtitle: 'Create a free account in seconds to publish posts, photos, and short videos.',
    ctaLabel: 'Create free account',
  },
  like: {
    title: 'Like & boost creators',
    subtitle: 'Sign in to like posts and shape your personalized For You feed.',
    ctaLabel: 'Join to like posts',
  },
  comment: {
    title: 'Join the conversation',
    subtitle: 'Sign in to reply to posts, @mention creators, and connect in threads.',
    ctaLabel: 'Join to comment',
  },
  bookmark: {
    title: 'Save posts for later',
    subtitle: 'Build your personal Saved collection across devices with a free Enj. account.',
    ctaLabel: 'Join to save posts',
  },
  follow: {
    title: 'Follow creators you love',
    subtitle: 'Sign in to follow creators and unlock your custom Following feed.',
    ctaLabel: 'Join to follow',
  },
  story: {
    title: 'Publish 24-hour Stories',
    subtitle: 'Share moments with custom gradients, photos, and short clips that last 24 hours.',
    ctaLabel: 'Join to add a story',
  },
  'story-react': {
    title: 'React & reply to Stories',
    subtitle: 'Sign in to send quick emoji reactions and replies directly to story creators.',
    ctaLabel: 'Join to react',
  },
  message: {
    title: 'Message directly in real time',
    subtitle: 'Send instant DMs, media, replies, and disappearing snaps with typing & read receipts.',
    ctaLabel: 'Join to message',
  },
  'reels-limit': {
    title: 'Unlock unlimited Reels',
    subtitle: 'You have finished your guest Reels preview. Sign in free to keep watching, liking & saving Reels.',
    ctaLabel: 'Join to watch all Reels',
  },
  sidebar: {
    title: 'Unlock every Enj. feature',
    subtitle: 'Sign in or create a free account to access all member tools, DMs, Saved library & creator profile.',
    ctaLabel: 'Create free account',
  },
  general: {
    title: 'Get the full Enj. experience',
    subtitle: 'Sign in or create your free account to post, follow creators, and chat live.',
    ctaLabel: 'Create free account',
  },
};

export const DEFAULT_SIDEBAR_ITEMS: SidebarItemConfig[] = [
  {
    key: 'home',
    label: 'Home',
    path: '/',
    iconKey: 'home',
    requiresAuth: false,
    exact: true,
    feature: {
      iconKey: 'home',
      title: 'Home Feed',
      subtitle: 'Reels preview & community highlights',
      description: 'Preview trending Reels and highlights across Enj.',
      highlights: ['Preview Reels right from the landing page', 'Sign in to publish posts & follow creators'],
      ctaLabel: 'Create free account',
    },
  },
  {
    key: 'reels',
    label: 'Reels',
    path: '/reels',
    iconKey: 'reels',
    requiresAuth: false,
    feature: {
      iconKey: 'reels',
      title: 'Enj Reels',
      subtitle: 'Full-screen short photos & vertical videos',
      description: 'Swipe through Reels with instant likes, saves & creator follows.',
      highlights: ['Guests preview up to 5 Reels', 'Sign in to unlock unlimited Reels'],
      ctaLabel: 'Join to watch all Reels',
    },
  },
  {
    key: 'explore',
    label: 'Explore',
    path: '/explore',
    iconKey: 'explore',
    requiresAuth: false,
    feature: {
      iconKey: 'explore',
      title: 'Explore & Trends',
      subtitle: 'Discover rising creators & topics',
      description: 'Browse trending posts, creators, and hashtags across the community.',
      highlights: ['Visual trending grid', 'Real-time hashtag discovery'],
      ctaLabel: 'Create free account',
    },
  },
  {
    key: 'messages',
    label: 'Messages',
    path: '/messages',
    iconKey: 'messages',
    requiresAuth: true,
    feature: {
      iconKey: 'messages',
      title: 'Real-Time Direct Messages',
      subtitle: 'Instant chats with media, replies & disappearing snaps',
      description: 'Connect 1-on-1 with creators on Enj through live WebSocket messaging.',
      highlights: [
        'Send instant text, photos, videos & reply threads',
        'Live typing indicators, read receipts & disappearing timers',
        'Unsend messages anytime from any conversation',
      ],
      ctaLabel: 'Join to start messaging',
    },
  },
  {
    key: 'saved',
    label: 'Saved',
    path: '/saved',
    iconKey: 'saved',
    requiresAuth: true,
    feature: {
      iconKey: 'saved',
      title: 'Saved Collection',
      subtitle: 'Your private bookmark library across every device',
      description: 'Bookmark your favorite posts and Reels so you can revisit them anytime.',
      highlights: [
        '1-tap save from Home Feed, Explore, or Reels',
        'Synced privately to your account across devices',
        'Organize inspiration & clips without clutter',
      ],
      ctaLabel: 'Join to save posts',
    },
  },
  {
    key: 'search',
    label: 'Search',
    path: '/search',
    iconKey: 'search',
    requiresAuth: false,
    feature: {
      iconKey: 'search',
      title: 'Global Search',
      subtitle: 'Find people, posts & hashtags',
      description: 'Search instantly across creators, posts, and hashtags.',
      highlights: ['Keyword & #hashtag lookup', 'Discover creator profiles'],
      ctaLabel: 'Create free account',
    },
  },
  {
    key: 'settings',
    label: 'Settings',
    path: '/settings/profile',
    iconKey: 'settings',
    requiresAuth: true,
    exact: true,
    feature: {
      iconKey: 'settings',
      title: 'Privacy & Account Controls',
      subtitle: 'Customize who reaches you, media playback & security',
      description: 'Take full control of your Enj profile, privacy rules, quiet hours, and data preferences.',
      highlights: [
        'Private account mode, DM & comment permissions',
        'Notification quiet hours & activity status controls',
        'Data saver & autoplay video preferences',
      ],
      ctaLabel: 'Join to customize privacy',
    },
  },
  {
    key: 'profile',
    label: 'Profile',
    path: '/login',
    iconKey: 'profile',
    requiresAuth: true,
    feature: {
      iconKey: 'profile',
      title: 'Your Creator Profile',
      subtitle: 'Build your identity, followers, posts & 24h Stories',
      description: 'Claim your @handle, customize your profile banner, and share posts, Reels, and 24h Stories.',
      highlights: [
        'Custom avatar, banner photo, bio, website & location',
        'Publish posts, Reels & 24-hour gradient/media Stories',
        'Track followers, following, likes & story viewers',
      ],
      ctaLabel: 'Claim your profile',
    },
  },
];

const RETURN_PATH_KEY = 'enj_return_to';
const DRAFT_POST_KEY = 'enj_guest_draft_post';

function isSafeReturnPath(path: string): boolean {
  if (!path || !path.startsWith('/') || path.startsWith('//')) return false;
  const pathname = path.split(/[?#]/, 1)[0];
  return pathname !== '/login' && pathname !== '/signup';
}

export function saveReturnPath(path: string): void {
  try {
    if (isSafeReturnPath(path)) {
      sessionStorage.setItem(RETURN_PATH_KEY, path);
    }
  } catch {
    // ignore storage errors
  }
}

export function consumeReturnPath(): string {
  try {
    const saved = sessionStorage.getItem(RETURN_PATH_KEY);
    sessionStorage.removeItem(RETURN_PATH_KEY);
    if (saved && isSafeReturnPath(saved)) {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return '/';
}

export function saveGuestDraftPost(content: string): void {
  try {
    const trimmed = content.trim();
    if (trimmed) {
      sessionStorage.setItem(DRAFT_POST_KEY, trimmed);
    }
  } catch {
    // ignore storage errors
  }
}

export function consumeGuestDraftPost(): string {
  try {
    const draft = sessionStorage.getItem(DRAFT_POST_KEY) || '';
    sessionStorage.removeItem(DRAFT_POST_KEY);
    return draft;
  } catch {
    return '';
  }
}
