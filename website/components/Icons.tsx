import { SVGProps } from 'react';

/** Минималистичные линейные иконки в стиле сайта: тонкий штрих, цвет берётся из currentColor. */
type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (size: number, p: SVGProps<SVGSVGElement>): SVGProps<SVGSVGElement> => ({
  width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, ...p,
});

export const BellIcon = ({ size = 20, ...p }: P) => (
  <svg {...base(size, p)}><path d="M6 9.5a6 6 0 0 1 12 0c0 4.2 1.4 5.6 2 6.5H4c.6-.9 2-2.3 2-6.5Z" /><path d="M10 19.5a2 2 0 0 0 4 0" /></svg>
);
export const SearchIcon = ({ size = 18, ...p }: P) => (
  <svg {...base(size, p)}><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></svg>
);
export const CameraIcon = ({ size = 22, ...p }: P) => (
  <svg {...base(size, p)}><path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.2l1.1-1.7A1.5 1.5 0 0 1 10 4.6h4a1.5 1.5 0 0 1 1.2.7L16.3 7h2.2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5Z" /><circle cx="12" cy="13" r="3.2" /></svg>
);
export const ThumbUpIcon = ({ size = 18, ...p }: P) => (
  <svg {...base(size, p)}><path d="M8 11v8H5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1Z" /><path d="M8 11l3.2-6.2a1.6 1.6 0 0 1 3 .9L13.6 9H18a2 2 0 0 1 2 2.4l-1.2 6A2 2 0 0 1 16.8 19H8" /></svg>
);
export const ThumbDownIcon = ({ size = 18, ...p }: P) => (
  <svg {...base(size, p)}><path d="M8 13V5H5a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1Z" /><path d="M8 13l3.2 6.2a1.6 1.6 0 0 0 3-.9L13.6 15H18a2 2 0 0 0 2-2.4l-1.2-6A2 2 0 0 0 16.8 5H8" /></svg>
);
export const UnlockIcon = ({ size = 28, ...p }: P) => (
  <svg {...base(size, p)}><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8.5 11V8a3.5 3.5 0 0 1 6.8-1.2" /></svg>
);
export const UnmuteIcon = ({ size = 28, ...p }: P) => (
  <svg {...base(size, p)}><path d="M4 10v4h3.5L12 18V6L7.5 10Z" /><path d="M15.5 9.5a3.5 3.5 0 0 1 0 5" /><path d="M18 7a7 7 0 0 1 0 10" /></svg>
);
export const CrownIcon = ({ size = 14, ...p }: P) => (
  <svg {...base(size, p)}><path d="m4 8 4 4 4-6 4 6 4-4-1.5 10h-13Z" /></svg>
);
export const ShieldIcon = ({ size = 14, ...p }: P) => (
  <svg {...base(size, p)}><path d="M12 3.5 5 6v5.5c0 4.2 2.8 7.2 7 9 4.2-1.8 7-4.8 7-9V6Z" /></svg>
);
export const UserIcon = ({ size = 14, ...p }: P) => (
  <svg {...base(size, p)}><circle cx="12" cy="8.5" r="3.5" /><path d="M5 20a7 7 0 0 1 14 0" /></svg>
);
export const SparkIcon = ({ size = 18, ...p }: P) => (
  <svg {...base(size, p)}><path d="M12 4v4M12 16v4M4 12h4M16 12h4" /><path d="m7 7 2 2M15 15l2 2M17 7l-2 2M9 15l-2 2" opacity=".55" /></svg>
);
export const CheckIcon = ({ size = 16, ...p }: P) => (
  <svg {...base(size, p)}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
);
export const ArrowRightIcon = ({ size = 16, ...p }: P) => (
  <svg {...base(size, p)}><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);
export const ChatIcon = ({ size = 18, ...p }: P) => (
  <svg {...base(size, p)}><path d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v6a2.5 2.5 0 0 1-2.5 2.5H11l-4 3.5V15h-.5A2.5 2.5 0 0 1 4 12.5Z" /></svg>
);
export const PinIcon = ({ size = 16, ...p }: P) => (
  <svg {...base(size, p)}><path d="m14.5 4.5 5 5-3 .8-3.2 3.2.4 3.5-1.2 1.2-3.5-3.5L5 19.5M9.5 9.5l-1.2-1.2 1.2-1.2 3.5.4 3.2-3.2" /></svg>
);
export const PlusIcon = ({ size = 16, ...p }: P) => (
  <svg {...base(size, p)}><path d="M12 5v14M5 12h14" /></svg>
);
export const WalletIcon = ({ size = 18, ...p }: P) => (
  <svg {...base(size, p)}><path d="M4 8a2 2 0 0 1 2-2h11v3" /><rect x="4" y="8" width="16" height="11" rx="2" /><circle cx="16" cy="13.5" r="1" fill="currentColor" /></svg>
);
export const LockIcon = ({ size = 18, ...p }: P) => (
  <svg {...base(size, p)}><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" /></svg>
);
export const FriendsIcon = ({ size = 18, ...p }: P) => (
  <svg {...base(size, p)}><circle cx="9" cy="8.5" r="3" /><path d="M3.5 19a5.5 5.5 0 0 1 11 0" /><circle cx="17" cy="9.5" r="2.4" /><path d="M16.5 14.2A4.6 4.6 0 0 1 21 19" /></svg>
);
export const ClockIcon = ({ size = 16, ...p }: P) => (
  <svg {...base(size, p)}><circle cx="12" cy="12" r="8" /><path d="M12 7.5V12l3 2" /></svg>
);
export const EyeIcon = ({ size = 16, ...p }: P) => (
  <svg {...base(size, p)}><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="2.8" /></svg>
);
export const PencilIcon = ({ size = 16, ...p }: P) => (
  <svg {...base(size, p)}><path d="m4 20 1-4L16.5 4.5a1.8 1.8 0 0 1 2.5 0l.5.5a1.8 1.8 0 0 1 0 2.5L8 19Z" /><path d="m14.5 6.5 3 3" /></svg>
);
export const TrashIcon = ({ size = 16, ...p }: P) => (
  <svg {...base(size, p)}><path d="M4.5 7h15M9.5 7V4.8c0-.4.3-.8.8-.8h3.4c.5 0 .8.4.8.8V7M6.5 7l.8 12a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4L17.5 7" /></svg>
);
export const FlagIcon = ({ size = 16, ...p }: P) => (
  <svg {...base(size, p)}><path d="M5.5 20V4.5M5.5 5h11l-2 3.5 2 3.5h-11" /></svg>
);
export const QuoteIcon = ({ size = 16, ...p }: P) => (
  <svg {...base(size, p)}><path d="M10 7H6.5A1.5 1.5 0 0 0 5 8.5V12a1.5 1.5 0 0 0 1.5 1.5H9V15a2 2 0 0 1-2 2M19 7h-3.5A1.5 1.5 0 0 0 14 8.5V12a1.5 1.5 0 0 0 1.5 1.5H18V15a2 2 0 0 1-2 2" /></svg>
);
export const MailIcon = ({ size = 16, ...p }: P) => (
  <svg {...base(size, p)}><rect x="3.5" y="5.5" width="17" height="13" rx="2" /><path d="m4 7.5 8 6 8-6" /></svg>
);
export const BellOffIcon = ({ size = 16, ...p }: P) => (
  <svg {...base(size, p)}><path d="M6 9.5c0-1.3.4-2.4 1.1-3.3M9.5 4.6A6 6 0 0 1 18 9.5c0 3 .7 4.6 1.3 5.6M6.2 16H4c.6-.9 2-2.3 2-6.5" /><path d="M10 19.5a2 2 0 0 0 4 0M4 4l16 16" /></svg>
);
export const WarnIcon = ({ size = 16, ...p }: P) => (
  <svg {...base(size, p)}><path d="M12 4.5 3.5 19h17Z" /><path d="M12 10v4M12 16.8v.2" /></svg>
);
export const BanIcon = ({ size = 16, ...p }: P) => (
  <svg {...base(size, p)}><circle cx="12" cy="12" r="8" /><path d="m6.5 6.5 11 11" /></svg>
);
export const MenuLinesIcon = ({ size = 16, ...p }: P) => (
  <svg {...base(size, p)}><path d="M4 7h16M4 12h16M4 17h10" /></svg>
);
/** Логотипы VK и Telegram: цельные однотонные знаки, цвет берут из currentColor (в тон сайта). */
const solid = (size: number, p: SVGProps<SVGSVGElement>): SVGProps<SVGSVGElement> => ({
  width: size, height: size, viewBox: '0 0 24 24', fill: 'currentColor', fillRule: 'evenodd', 'aria-hidden': true, ...p,
});
export const TelegramIcon = ({ size = 18, ...p }: P) => (
  <svg {...solid(size, p)}><path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" /></svg>
);
export const VkIcon = ({ size = 18, ...p }: P) => (
  <svg {...solid(size, p)}><path d="M15.684 0H8.316C1.592 0 0 1.592 0 8.316v7.368C0 22.408 1.592 24 8.316 24h7.368C22.408 24 24 22.408 24 15.684V8.316C24 1.592 22.408 0 15.684 0zm3.692 17.123h-1.744c-.66 0-.864-.525-2.05-1.727-1.033-1-1.49-1.135-1.744-1.135-.356 0-.458.102-.458.593v1.575c0 .424-.135.678-1.253.678-1.846 0-3.896-1.118-5.335-3.202C4.624 10.857 4.03 8.57 4.03 8.096c0-.254.102-.491.593-.491h1.744c.44 0 .61.203.78.677.863 2.49 2.303 4.675 2.896 4.675.22 0 .322-.102.322-.66V9.721c-.068-1.186-.695-1.287-.695-1.71 0-.204.17-.407.44-.407h2.744c.373 0 .508.203.508.643v3.473c0 .372.17.508.271.508.22 0 .407-.136.813-.542 1.254-1.406 2.151-3.574 2.151-3.574.119-.254.322-.491.763-.491h1.744c.525 0 .644.27.525.643-.22 1.017-2.354 4.031-2.354 4.031-.186.305-.254.44 0 .78.186.254.796.779 1.202 1.253.745.847 1.32 1.558 1.473 2.05.17.49-.085.744-.576.744z" /></svg>
);
export const LinkIcon = ({ size = 18, ...p }: P) => (
  <svg {...base(size, p)}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1" /></svg>
);
