import {useI18n} from '../i18n';

interface Pad2PSIconProps {
  className?: string;
  accentColor?: string;
}

export function Pad2PSConnectIcon({
  className = 'w-10 h-10',
  accentColor = 'var(--accent-color)',
}: Pad2PSIconProps) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="pad2ps-connect-bg" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#181820" />
          <stop offset="100%" stopColor="#0C0C10" />
        </linearGradient>
      </defs>

      {/* Rounded Emblem Base */}
      <rect
        x="2"
        y="2"
        width="36"
        height="36"
        rx="10"
        fill="url(#pad2ps-connect-bg)"
        stroke={accentColor}
        strokeOpacity="0.65"
        strokeWidth="1.5"
      />

      {/* Desktop / Laptop Display Frame */}
      <rect
        x="7.5"
        y="11"
        width="17"
        height="12.5"
        rx="2.6"
        fill="#0B0B0F"
        stroke="#FAFAFA"
        strokeWidth="1.65"
      />
      <path
        d="M16 23.5V26.2M12.2 26.5H19.8"
        stroke="#A1A1AA"
        strokeWidth="1.6"
        strokeLinecap="round"
      />

      {/* Subtle Signal Node inside Desktop Display */}
      <path
        d="M11.5 17.2H17.5"
        stroke={accentColor}
        strokeOpacity="0.7"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="11.5" cy="17.2" r="1.15" fill={accentColor} />

      {/* Wireless Wi-Fi / LAN Waves */}
      <circle cx="26.4" cy="13.4" r="1.15" fill={accentColor} />
      <path
        d="M26.4 10.4C28.1 10.4 29.4 11.7 29.4 13.4"
        stroke="#FAFAFA"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M26.4 7.5C29.7 7.5 32.3 10.1 32.3 13.4"
        stroke={accentColor}
        strokeWidth="1.55"
        strokeLinecap="round"
      />

      {/* Clean Cutout Backing for Overlapping Smartphone */}
      <rect x="20.2" y="15.2" width="13.4" height="17.6" rx="3.4" fill="#101015" />

      {/* Smartphone Frame */}
      <rect
        x="21.8"
        y="16.8"
        width="10.2"
        height="14.4"
        rx="2.5"
        fill="#0B0B0F"
        stroke={accentColor}
        strokeWidth="1.75"
      />
      <path
        d="M25.4 19.2H28.4"
        stroke="#FAFAFA"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <circle cx="26.9" cy="28.3" r="0.95" fill="#FAFAFA" />
    </svg>
  );
}

export const Pad2PSIcon = Pad2PSConnectIcon;

interface Pad2PSConnectLogoProps {
  compact?: boolean;
}

export function Pad2PSConnectLogo({compact = false}: Pad2PSConnectLogoProps) {
  const {t} = useI18n();

  return (
    <div className="group inline-flex items-center gap-2.5 min-w-0 select-none">
      <div
        className="shrink-0 transition-transform duration-200 group-hover:scale-105"
        style={{
          filter: 'drop-shadow(0 0 8px rgba(var(--accent-rgb), 0.35))',
        }}
      >
        <Pad2PSConnectIcon className={compact ? 'w-8 h-8' : 'w-10 h-10'} />
      </div>

      <div className="min-w-0">
        <div className="flex items-baseline gap-1.5 leading-none">
          <span
            className={compact ? 'text-[15px] tracking-tight' : 'text-[18px] tracking-tight'}
            style={{
              fontFamily: '"Orbitron", "Outfit", ui-sans-serif, sans-serif',
              fontWeight: 800,
            }}
          >
            <span className="text-[#FAFAFA]">Pad</span>
            <span
              className="mx-[1px]"
              style={{
                color: 'var(--accent-color)',
                textShadow: '0 0 12px rgba(var(--accent-rgb), 0.85)',
              }}
            >
              2
            </span>
            <span className="text-[#FAFAFA]">PS</span>
          </span>
          <span
            className={`font-display font-semibold tracking-wide text-[#D4D4D8] ${
              compact ? 'text-[12px]' : 'text-[13px]'
            }`}
          >
            Connect
          </span>
        </div>

        {!compact && (
          <p className="text-[11px] text-[#A1A1AA] truncate mt-0.5">
            {t.brand.subtitle}
          </p>
        )}
      </div>
    </div>
  );
}
