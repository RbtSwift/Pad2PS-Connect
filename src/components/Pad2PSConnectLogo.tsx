interface Pad2PSIconProps {
  className?: string;
  accentColor?: string;
}

export function Pad2PSIcon({
  className = 'w-10 h-6',
  accentColor = 'var(--accent-color)',
}: Pad2PSIconProps) {
  return (
    <svg
      viewBox="1.5 8 29 18.5"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <g transform="translate(-1.2 -1.2) scale(1.075)">
        <path
          d="M8.8 10.2C6.4 10.2 4.8 12.1 4.4 14.8L3.4 20.6C3.1 22.6 4.4 24.2 6.1 24.2C7.6 24.2 8.7 22.8 9.6 20.8C10.2 19.4 10.9 19 11.9 19.6C12.8 20.2 14.1 20.5 16 20.5C17.9 20.5 19.2 20.2 20.1 19.6C21.1 19 21.8 19.4 22.4 20.8C23.3 22.8 24.4 24.2 25.9 24.2C27.6 24.2 28.9 22.6 28.6 20.6L27.6 14.8C27.2 12.1 25.6 10.2 23.2 10.2C21.6 10.2 20.6 11 19.5 11.2H12.5C11.4 11 10.4 10.2 8.8 10.2Z"
          fill="#121216"
          stroke={accentColor}
          strokeWidth="1.55"
          strokeLinejoin="round"
        />
        <path
          d="M8.1 15.1H10.9M9.5 13.7V16.5"
          stroke="#FAFAFA"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <circle cx="22.5" cy="13.2" r="0.95" fill="#34D399" />
        <circle cx="24.2" cy="14.9" r="0.95" fill="#FB7185" />
        <circle cx="22.5" cy="16.6" r="0.95" fill="#60A5FA" />
        <circle cx="20.8" cy="14.9" r="0.95" fill="#F472B6" />
        <text
          x="16"
          y="17.8"
          textAnchor="middle"
          fill="#FAFAFA"
          stroke={accentColor}
          strokeWidth="0.35"
          style={{
            fontFamily: '"Orbitron", "Outfit", sans-serif',
            fontWeight: 900,
            fontSize: '8.5px',
          }}
        >
          2
        </text>
      </g>
    </svg>
  );
}

interface Pad2PSConnectLogoProps {
  compact?: boolean;
}

export function Pad2PSConnectLogo({compact = false}: Pad2PSConnectLogoProps) {
  return (
    <div className="group inline-flex items-center gap-2.5 min-w-0 select-none">
      <div
        className="shrink-0 transition-transform duration-200 group-hover:scale-105"
        style={{
          filter: 'drop-shadow(0 0 8px rgba(var(--accent-rgb), 0.38))',
        }}
      >
        <Pad2PSIcon className={compact ? 'w-9 h-6' : 'w-11 h-7'} />
      </div>

      <div className="min-w-0">
        <div className="flex items-baseline gap-1.5 leading-none">
          <span
            className={compact ? 'text-[15px] tracking-tight' : 'text-[19px] tracking-tight'}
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
            Integração Local Wi-Fi / LAN
          </p>
        )}
      </div>
    </div>
  );
}
