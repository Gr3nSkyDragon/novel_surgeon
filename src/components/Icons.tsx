import type { ReactNode, SVGProps } from "react";

// A small hand-rolled icon set (24px grid, 1.75 stroke) so the app needs no icon dependency.
type IconProps = SVGProps<SVGSVGElement> & { size?: number };

/** `turns`: it points along the line, so it points the other way in a language read from right to left. */
function make(paths: ReactNode, displayName: string, turns = false) {
  const Icon = ({ size = 18, ...rest }: IconProps) => (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      data-turns={turns || undefined}
      {...rest}
    >
      {paths}
    </svg>
  );
  Icon.displayName = displayName;
  return Icon;
}

export const PenIcon = make(<><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></>, "PenIcon");
export const ListIcon = make(<><path d="M8 6h13M8 12h13M8 18h13" /><circle cx="3.5" cy="6" r="1" /><circle cx="3.5" cy="12" r="1" /><circle cx="3.5" cy="18" r="1" /></>, "ListIcon", true);
export const BulbIcon = make(<><path d="M9 18h6M10 22h4" /><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V17h6v-.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2Z" /></>, "BulbIcon");
export const SproutIcon = make(<><path d="M12 21v-9" /><path d="M12 12c0-3.5-2.5-6-7-6 0 3.8 2.6 6 7 6Z" /><path d="M12 14c0-3.3 2.2-5.5 6.5-5.5 0 3.5-2.4 5.5-6.5 5.5Z" /><path d="M8 21h8" /></>, "SproutIcon");
export const TimerIcon = make(<><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2.5" /><path d="M10 2h4" /></>, "TimerIcon");
export const GripIcon = make(<><circle cx="9" cy="6" r="1" /><circle cx="15" cy="6" r="1" /><circle cx="9" cy="12" r="1" /><circle cx="15" cy="12" r="1" /><circle cx="9" cy="18" r="1" /><circle cx="15" cy="18" r="1" /></>, "GripIcon");
export const ImageIcon = make(<><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="9" cy="9" r="2" /><path d="m21 15-5-5L5 21" /></>, "ImageIcon");
export const ChartIcon = make(<><path d="M3 3v18h18" /><path d="M7 16v-4M12 16V8M17 16v-7" /></>, "ChartIcon");
export const BooksIcon = make(<><path d="M4 19.5V5a2 2 0 0 1 2-2h4v18H6a2 2 0 0 1-2-1.5Z" /><path d="M10 3h4v18h-4" /><path d="m15 4 3.5-1 3 16.5-3.5 1Z" /></>, "BooksIcon");
/** [1], the way a note is marked in print and online. */
export const FootnoteIcon = make(<path d="M8.500 5H5v14h3.500M15.500 5H19v14h-3.500M10.300 9.700 12.300 8.200v7.600" />, "FootnoteIcon");
export const MortarIcon = make(<><path d="M3.5 11h17M5 11c0 4 2 7 5.5 7.5h3C17 18 19 15 19 11" /><path d="M12 18.5V21M8 21h8" /><path d="m12.2 11 4.2-7.3a1.35 1.35 0 0 1 2.35 1.35L15.3 11" /></>, "MortarIcon");
export const MinusIcon = make(<path d="M5 12h14" />, "MinusIcon");
export const PlusIcon = make(<path d="M12 5v14M5 12h14" />, "PlusIcon");
export const UndoIcon = make(<><path d="M9 14 4 9l5-5" /><path d="M4 9h11a5 5 0 0 1 0 10h-3" /></>, "UndoIcon");
export const RedoIcon = make(<><path d="m15 14 5-5-5-5" /><path d="M20 9H9a5 5 0 0 0 0 10h3" /></>, "RedoIcon");
export const ShuffleIcon = make(<><path d="M3 7h3.5c5 0 6 10 11 10H21" /><path d="M3 17h3.5c1.6 0 2.8-1 3.8-2.4" /><path d="M14 9.3C15 7.9 16 7 17.5 7H21" /><path d="m18 4 3 3-3 3" /><path d="m18 14 3 3-3 3" /></>, "ShuffleIcon");
export const DownloadIcon = make(<><path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" /></>, "DownloadIcon");
export const UploadIcon = make(<><path d="M12 21V9" /><path d="m7 14 5-5 5 5" /><path d="M5 3h14" /></>, "UploadIcon");
export const SettingsIcon = make(<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" /></>, "SettingsIcon");
export const SearchIcon = make(<><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></>, "SearchIcon");
export const ScissorsIcon = make(<><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12" /></>, "ScissorsIcon");
export const TrashIcon = make(<><path d="M3 6h18" /><path d="M8 6V4h8v2" /><path d="M19 6l-1 14H6L5 6" /></>, "TrashIcon");
export const CloseIcon = make(<path d="M18 6 6 18M6 6l12 12" />, "CloseIcon");
export const CheckIcon = make(<path d="M20 6 9 17l-5-5" />, "CheckIcon");
export const ChevronLeftIcon = make(<path d="m15 18-6-6 6-6" />, "ChevronLeftIcon", true);
export const ChevronRightIcon = make(<path d="m9 18 6-6-6-6" />, "ChevronRightIcon", true);
export const ChevronDownIcon = make(<path d="m6 9 6 6 6-6" />, "ChevronDownIcon");
export const ChevronUpIcon = make(<path d="m6 15 6-6 6 6" />, "ChevronUpIcon");
export const MoreIcon = make(<><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>, "MoreIcon");
export const SparkIcon = make(<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8" />, "SparkIcon");
export const FolderIcon = make(<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />, "FolderIcon");
export const KeyboardIcon = make(<><rect x="2" y="6" width="20" height="12" rx="2" /><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" /></>, "KeyboardIcon");
export const LinkIcon = make(<><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></>, "LinkIcon");
export const ShrinkIcon = make(<><path d="M3 8h3a2 2 0 0 0 2-2V3M16 3v3a2 2 0 0 0 2 2h3M21 16h-3a2 2 0 0 0-2 2v3M8 21v-3a2 2 0 0 0-2-2H3" /></>, "ShrinkIcon");
export const FitIcon = make(<><path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3" /></>, "FitIcon");
export const NoteIcon = make(<><path d="M5 3h10l4 4v14H5Z" /><path d="M15 3v4h4M9 12h6M9 16h4" /></>, "NoteIcon");
export const MicIcon = make(<><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v4M8 22h8" /></>, "MicIcon");
export const StickyNoteIcon = make(<><path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8l-6 6H6a2 2 0 0 1-2-2Z" /><path d="M20 14h-4a2 2 0 0 0-2 2v4M8 9h8M8 13h3" /></>, "StickyNoteIcon");
export const PinIcon = make(<><path d="M12 16v6" /><path d="M8 3h8M9 3v6l-3 4v3h12v-3l-3-4V3" /></>, "PinIcon");
export const TopicIcon = make(<><rect x="3" y="8" width="18" height="8" rx="4" /></>, "TopicIcon");
export const StarIcon = make(<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9Z" />, "StarIcon");
export const PoetryIcon = make(<path d="M8 5h9M8 9h12M8 15h11M8 19h7M4 5v14" />, "PoetryIcon");
/** The square speech bubble of a game or a visual novel. */
export const BoxIcon = make(<><path d="M3 4h18v12h-9l-5 5v-5H3Z" /><path d="M7 8.500h10M7 11.500h6" /></>, "BoxIcon");
export const SigmaIcon = make(<path d="M17.500 7.500V4.500H6l6.500 7.500L6 19.500h11.500v-3" />, "SigmaIcon");
export const FlagIcon = make(<><path d="M5 21V4" /><path d="M5 4h12l-2.2 4.2L17 12.5H5" /></>, "FlagIcon");
export const InfoIcon = make(<><circle cx="12" cy="12" r="9" /><path d="M12 11v6" /><path d="M12 8h.01" /></>, "InfoIcon");
export const EyeIcon = make(<><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>, "EyeIcon");
export const ThesaurusIcon = make(<><path d="M5 18.500V5.500A2.500 2.500 0 0 1 7.500 3H19v18H7.500a2.500 2.500 0 0 1 0-5H19" /><path d="m9 13 3-7 3 7M10.100 10.500h3.800" /></>, "ThesaurusIcon");
export const OpenBookIcon = make(<><path d="M2 5.5A1.5 1.5 0 0 1 3.5 4H9a3 3 0 0 1 3 3v13a2.5 2.5 0 0 0-2.5-2.5H2Z" /><path d="M22 5.5A1.5 1.5 0 0 0 20.5 4H15a3 3 0 0 0-3 3v13a2.5 2.5 0 0 1 2.5-2.5H22Z" /></>, "OpenBookIcon");
export const CalendarIcon = make(<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>, "CalendarIcon");
export const TimelineIcon = make(<><path d="M3 12h18" /><circle cx="6" cy="12" r="2" /><circle cx="13" cy="12" r="2" /><path d="M6 5v3M13 16v3M19 5v3" /><circle cx="19" cy="12" r="2" /></>, "TimelineIcon");
export const SubwayIcon = make(<><path d="M3 7h18M3 17h18" /><circle cx="8" cy="7" r="2" /><circle cx="16" cy="17" r="2" /><path d="M8 9v6l8 2" /></>, "SubwayIcon");
export const GraphIcon = make(<><path d="M3 20h18" /><path d="M3 15c2.5 0 3.5-7 6.5-7s3 6 6 6 3.5-5 5.5-5" /></>, "GraphIcon");
export const TableIcon = make(<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M9 4v16" /></>, "TableIcon");
export const PhoneIcon = make(<><rect x="6.5" y="2" width="11" height="20" rx="2.5" /><path d="M11 18.5h2" /></>, "PhoneIcon");
export const QuillIcon = make(<><path d="M20.5 3.5C12 3.5 6.5 8 6 17.5c8.5 0.2 13.5-5 14.5-14Z" /><path d="M3 21 14.5 9.5" /></>, "QuillIcon");
export const SunIcon = make(<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>, "SunIcon");
export const MoonIcon = make(<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />, "MoonIcon");
export const ArrowRightIcon = make(<><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>, "ArrowRightIcon", true);
export const ScratchpadIcon = make(<><path d="M5 6.500h14v11l-3.500 3.500H5Z" /><path d="M8.500 3.500v5M12 3.500v5M15.500 3.500v5M8.500 12.500h7M8.500 16h4" /></>, "ScratchpadIcon");
export const ResearchIcon = make(<><path d="M10 20.500H5v-17h9l5 5V10" /><path d="M8.500 8.500h3M8.500 12.500h2" /><circle cx="15.500" cy="15.500" r="3.500" /><path d="m18 18 3 3" /></>, "ResearchIcon");
export const BesideIcon = make(<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M12 4v16M6 8.500h3M15 8.500h3M6 12h3M15 12h3" /></>, "BesideIcon");
export const SwapIcon = make(<><path d="M4 8h15M15.500 4.500 19 8l-3.500 3.500" /><path d="M20 16H5M8.500 12.500 5 16l3.500 3.500" /></>, "SwapIcon");
export const SidebarIcon = make(<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" /></>, "SidebarIcon");
export const SpeakerIcon = make(<><path d="M4 9.5v5h3.5L12 19V5L7.5 9.5Z" /><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.3 6.2a8.2 8.2 0 0 1 0 11.6" /></>, "SpeakerIcon");
export const PlayIcon = make(<path d="M7 4.5v15l12-7.5Z" fill="currentColor" />, "PlayIcon");
export const PauseIcon = make(<path d="M8 5v14M16 5v14" strokeWidth={3.5} />, "PauseIcon");
export const LineBackIcon = make(<><path d="M18 5.5v13L8 12Z" fill="currentColor" /><path d="M5.5 5v14" /></>, "LineBackIcon", true);
export const LineNextIcon = make(<><path d="M6 5.5v13L16 12Z" fill="currentColor" /><path d="M18.5 5v14" /></>, "LineNextIcon", true);
export const MoveIcon = make(<path d="m5 3 14 8-6.300 1.700L9.500 19Z" />, "MoveIcon");
export const SheetIcon = make(<><path d="M6 3h12v15a3 3 0 0 1-3 3H6a3 3 0 0 0 3-3V3" /><path d="M12.500 8H15M12.500 12H15" /><path d="M6 21a3 3 0 0 1-3-3h6" /></>, "SheetIcon");
export const LayersIcon = make(<><path d="m12 3 9 5-9 5-9-5Z" /><path d="m3 12.500 9 5 9-5" /><path d="m3 17 9 5 9-5" /></>, "LayersIcon");
export const EyeOffIcon = make(<><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><path d="M4 20 20 4" /></>, "EyeOffIcon");
export const CoastIcon = make(<><path d="M4 12c-1.500-4 2-8 6.500-7.500 2 .2 3 1.700 5 1.500 3-.3 5.500 2 4.500 5-.6 1.800-3 2-4.500 3.200-2.500 2-9 2.800-11.500-2.200Z" /><path d="M5 20c1.500-1 3-1 4.500 0s3 1 4.500 0 3-1 4.500 0" /></>, "CoastIcon");
export const DropIcon = make(<><path d="M12 3.500c3.200 3.900 6 7 6 10.500a6 6 0 0 1-12 0c0-3.500 2.800-6.600 6-10.500Z" /><path d="M9 14.500a3 3 0 0 0 2.500 2.500" /></>, "DropIcon");
export const MountainIcon = make(<><path d="m2 19 7-13 4.500 8" /><path d="m11 19 5.500-9L22 19Z" /><path d="M2 19h9M9 6l1 6" /></>, "MountainIcon");
export const RiverIcon = make(<><path d="M6 3c0 5 9 4 9 9s-7 4-7 9" /><path d="M10 3c0 4 9 4 9 9s-7 5-7 9" /></>, "RiverIcon");
export const LettersIcon = make(<><path d="M5 6V4h14v2" /><path d="M12 4v16M9 20h6" /></>, "LettersIcon");
export const EraserIcon = make(<><path d="m4 14 9.500-9.500a2 2 0 0 1 2.800 0l3.700 3.700a2 2 0 0 1 0 2.800L11 20H8l-4-3.500a1.700 1.700 0 0 1 0-2.500Z" /><path d="m9 9.500 6.500 6.500M11 20h9" /></>, "EraserIcon");
export const PlanetIcon = make(<><circle cx="12" cy="12" r="5.5" /><path d="M7.300 9.200C4 10.800 2 12.800 2.500 14.200c.8 2 6 1.500 11.300-.8s8.700-5.700 7.700-7.600c-.6-1.300-3.200-1.400-6.500-.5" /></>, "PlanetIcon");
export const BeltIcon = make(<><circle cx="12" cy="12" r="2.500" /><path d="M12 3h.01M17 4.600h.01M20.500 8.500h.01M21 13.500h.01M18.300 18.200h.01M13.500 20.800h.01M8 20h.01M4.200 16.500h.01M3 11.500h.01M5 6.700h.01M8 4h.01" strokeWidth={2.6} /></>, "BeltIcon");
export const JoinIcon = make(<><circle cx="5" cy="17" r="2" /><circle cx="10" cy="7" r="2" /><circle cx="19" cy="11" r="2" /><path d="m5.900 15.200 3.200-6.400M11.900 7.900l5.300 2.300" /></>, "JoinIcon");
export const LibraryIcon = make(<><path d="M4 5.500A2.500 2.500 0 0 1 6.500 3H19v18H6.500A2.500 2.500 0 0 1 4 18.500ZM4 18.500A2.500 2.500 0 0 1 6.500 16H19" /><path d="m11.500 6 .9 2.100 2.100.9-2.100.9-.9 2.100-.9-2.100-2.100-.9 2.100-.9Z" /></>, "LibraryIcon");
export const FigureIcon = make(<><path d="M4 20c0-5 2-8 6-8.500L9 8l3-4 2.500 2.500L19 8l-1 3-4 .5c2 2.500 2.500 5 2 8.500" /><path d="M14 7.500h.01" /></>, "FigureIcon");
