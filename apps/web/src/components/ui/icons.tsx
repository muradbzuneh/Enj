import React from 'react';
import { GOOGLE_ICON_PATHS } from './google-icon-paths';

export interface AppIconProps extends React.SVGAttributes<SVGSVGElement> {
  /** Use Google Material Symbols filled variant when true (also auto-detected from `fill-*` classes). */
  filled?: boolean;
  /** Compatibility with lucide-style strokeWidth prop without leaking invalid DOM attributes. */
  strokeWidth?: number | string;
}

function createMaterialIcon(outlineKey: string, filledKey?: string) {
  const IconComponent: React.FC<AppIconProps> = ({
    className = 'w-5 h-5',
    filled,
    strokeWidth: _strokeWidth,
    'aria-hidden': ariaHidden = true,
    ...rest
  }) => {
    const wantsFilled =
      filled ?? Boolean(filledKey && /\bfill-(?!none\b)/.test(className));
    const body =
      (wantsFilled && filledKey ? GOOGLE_ICON_PATHS[filledKey] : undefined) ??
      GOOGLE_ICON_PATHS[outlineKey] ??
      GOOGLE_ICON_PATHS['info-outline-rounded'] ??
      '';

    return (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden={ariaHidden}
        className={`shrink-0 inline-block ${className}`}
        {...rest}
        dangerouslySetInnerHTML={{ __html: body }}
      />
    );
  };

  IconComponent.displayName = `MaterialSymbol(${outlineKey})`;
  return IconComponent;
}

// Official Google Material Symbols (Rounded & Outlined/Filled pairs)
export const AlertCircle = createMaterialIcon('error-outline-rounded');
export const AlertTriangle = createMaterialIcon('warning-outline-rounded', 'warning-rounded');
export const ArrowLeft = createMaterialIcon('arrow-back-rounded');
export const ArrowRight = createMaterialIcon('arrow-forward-rounded');
export const AtSign = createMaterialIcon('alternate-email-rounded');
export const Ban = createMaterialIcon('block');
export const Bell = createMaterialIcon('notifications-outline-rounded', 'notifications-rounded');
export const BellOff = createMaterialIcon('notifications-off-outline-rounded');
export const Bookmark = createMaterialIcon('bookmark-outline-rounded', 'bookmark-rounded');
export const Calendar = createMaterialIcon('calendar-today-outline-rounded');
export const Camera = createMaterialIcon('photo-camera-outline-rounded', 'photo-camera-rounded');
export const Check = createMaterialIcon('check-rounded');
export const CheckCheck = createMaterialIcon('done-all-rounded');
export const CheckCircle2 = createMaterialIcon('check-circle-outline-rounded', 'check-circle-rounded');
export const ChevronDown = createMaterialIcon('keyboard-arrow-down-rounded');
export const ChevronLeft = createMaterialIcon('chevron-left-rounded');
export const ChevronRight = createMaterialIcon('chevron-right-rounded');
export const ChevronUp = createMaterialIcon('keyboard-arrow-up-rounded');
export const Coffee = createMaterialIcon('local-cafe-outline-rounded');
export const Compass = createMaterialIcon('explore-outline-rounded', 'explore-rounded');
export const Copy = createMaterialIcon('content-copy-outline-rounded');
export const DataSaver = createMaterialIcon('data-saver-on-rounded');
export const Devices = createMaterialIcon('devices-outline-rounded');
export const Download = createMaterialIcon('download-rounded');
export const Edit3 = createMaterialIcon('edit-outline-rounded');
export const Eye = createMaterialIcon('visibility-outline-rounded');
export const EyeOff = createMaterialIcon('visibility-off-outline-rounded');
export const Film = createMaterialIcon('movie-outline-rounded', 'movie-rounded');
export const Flame = createMaterialIcon('local-fire-department-outline-rounded', 'local-fire-department-rounded');
export const Globe = createMaterialIcon('language');
export const Grid = createMaterialIcon('grid-view-outline-rounded', 'grid-view-rounded');
export const Heart = createMaterialIcon('favorite-outline-rounded', 'favorite-rounded');
export const Home = createMaterialIcon('home-outline-rounded', 'home-rounded');
export const Image = createMaterialIcon('image-outline-rounded');
export const ImageIcon = Image;
export const ImageOff = createMaterialIcon('hide-image-outline-rounded');
export const Info = createMaterialIcon('info-outline-rounded');
export const Key = createMaterialIcon('key-outline-rounded');
export const Link = createMaterialIcon('link-rounded');
export const Link2 = Link;
export const Loader2 = createMaterialIcon('progress-activity');
export const Lock = createMaterialIcon('lock-outline', 'lock');
export const LogIn = createMaterialIcon('login-rounded');
export const LogOut = createMaterialIcon('logout-rounded');
export const Mail = createMaterialIcon('mail-outline-rounded');
export const MapPin = createMaterialIcon('location-on-outline-rounded');
export const Maximize = createMaterialIcon('fullscreen-rounded');
export const MessageCircle = createMaterialIcon('chat-bubble-outline-rounded', 'chat-bubble-rounded');
export const MessageSquare = MessageCircle;
export const Monitor = createMaterialIcon('desktop-windows-outline-rounded');
export const Moon = createMaterialIcon('dark-mode-outline-rounded');
export const MoreHorizontal = createMaterialIcon('more-horiz');
export const Music2 = createMaterialIcon('music-note-rounded');
export const Palette = createMaterialIcon('palette-outline', 'palette');
export const Pause = createMaterialIcon('pause-rounded');
export const Play = createMaterialIcon('play-arrow-rounded');
export const Plus = createMaterialIcon('add-rounded');
export const Radio = createMaterialIcon('sensors-rounded');
export const RefreshCw = createMaterialIcon('refresh-rounded');
export const Reply = createMaterialIcon('reply-rounded');
export const RotateCcw = createMaterialIcon('replay-rounded');
export const Search = createMaterialIcon('search-rounded');
export const Send = createMaterialIcon('send-rounded');
export const Server = createMaterialIcon('dns-outline', 'dns');
export const Settings = createMaterialIcon('settings-outline-rounded', 'settings-rounded');
export const Share2 = createMaterialIcon('ios-share-rounded', 'share');
export const Shield = createMaterialIcon('shield-outline-rounded');
export const Smile = createMaterialIcon('sentiment-satisfied-outline-rounded');
export const Sparkles = createMaterialIcon('auto-awesome-outline-rounded');
export const Sun = createMaterialIcon('light-mode-outline-rounded');
export const Timer = createMaterialIcon('timer-outline-rounded');
export const Trash2 = createMaterialIcon('delete-outline-rounded');
export const TrendingUp = createMaterialIcon('trending-up-rounded');
export const Upload = createMaterialIcon('cloud-upload-outline-rounded');
export const UploadCloud = Upload;
export const User = createMaterialIcon('person-outline-rounded', 'person-rounded');
export const UserCheck = createMaterialIcon('how-to-reg-outline-rounded');
export const UserPlus = createMaterialIcon('person-add-outline-rounded');
export const Users = createMaterialIcon('group-outline-rounded');
export const Verified = createMaterialIcon('verified-rounded');
export const Video = createMaterialIcon('videocam-outline-rounded', 'videocam-rounded');
export const Volume2 = createMaterialIcon('volume-up-rounded');
export const VolumeX = createMaterialIcon('volume-off-rounded');
export const Wand2 = createMaterialIcon('auto-fix');
export const X = createMaterialIcon('close-rounded');
export const Zap = createMaterialIcon('bolt-rounded');

/** Official multicolor Google 'G' brand logo per Google Sign-In guidelines. */
export const GoogleIcon: React.FC<React.SVGAttributes<SVGSVGElement>> = ({
  className = 'w-4 h-4',
  ...rest
}) => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    className={`shrink-0 inline-block ${className}`}
    {...rest}
  >
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.3 0 6.08-1.09 8.105-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.225 1.18-3.24 0-5.985-2.19-6.965-5.14H1.03v3.14C3.055 21.19 7.215 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.035 14.03a7.17 7.17 0 0 1 0-4.06V6.83H1.03a11.98 11.98 0 0 0 0 10.34l4.005-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.795 0 3.405.62 4.67 1.83l3.5-3.5C18.075 1.19 15.295 0 12 0 7.215 0 3.055 2.81 1.03 6.83l4.005 3.14C6.015 6.94 8.76 4.75 12 4.75Z"
    />
  </svg>
);
