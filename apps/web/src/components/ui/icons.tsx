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
