import { memo } from 'react';

export const MovementCostDiamond = memo(function MovementCostDiamond({ cost, highlighted = false }: { cost: number; highlighted?: boolean }) {
  return (
    <div
      className={`v3-move-diamond ${highlighted ? 'is-highlighted' : ''}`}
      aria-label={`单向移动消耗 ${cost} 魔力`}
      title={`常规单向移动消耗 ${cost} 魔力`}
    >
      <svg viewBox="0 0 76 52" className="v3-move-diamond__svg" aria-hidden="true">
        <defs>
          <linearGradient id="v3DiamondGold" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFE7A6" />
            <stop offset="50%" stopColor="#D4A657" />
            <stop offset="100%" stopColor="#8E5F24" />
          </linearGradient>
          <linearGradient id="v3DiamondCore" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#5C1622" />
            <stop offset="100%" stopColor="#260A11" />
          </linearGradient>
        </defs>
        {/* Left & Right ornate arrow wings */}
        <path
          d="M4 26 L22 17 L18 26 L22 35 Z"
          fill="url(#v3DiamondCore)"
          stroke="url(#v3DiamondGold)"
          strokeWidth="1.5"
        />
        <path
          d="M72 26 L52 15 L57 26 L52 37 Z"
          fill="url(#v3DiamondCore)"
          stroke="url(#v3DiamondGold)"
          strokeWidth="1.7"
        />
        {/* Central diamond seal */}
        <polygon
          points="38,4 58,26 38,48 18,26"
          fill="url(#v3DiamondCore)"
          stroke="url(#v3DiamondGold)"
          strokeWidth="2"
        />
        <polygon
          points="38,9 52,26 38,43 24,26"
          fill="none"
          stroke="rgba(255,227,160,0.45)"
          strokeWidth="1"
        />
      </svg>
      <span className="v3-move-diamond__cost">{cost}</span>
    </div>
  );
});

export const CommandSealCrest = memo(function CommandSealCrest({
  active,
  size = 24,
  index,
}: {
  active: boolean;
  size?: number;
  index: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      className={`v3-command-seal ${active ? 'is-active' : 'is-spent'}`}
      aria-label={`令咒 ${index + 1}（${active ? '可用' : '已消耗'}）`}
    >
      <path
        d="M18 3 L21.5 13 L31 8 L25 19 L31 27 L21 23.5 L18 33 L15 23.5 L5 27 L11 19 L5 8 L14.5 13 Z"
        fill={active ? 'rgba(217, 35, 54, 0.88)' : 'rgba(60, 66, 82, 0.25)'}
        stroke={active ? '#FF6B7A' : 'rgba(130, 140, 165, 0.4)'}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle
        cx="18"
        cy="18"
        r="3.2"
        fill={active ? '#FFE0E4' : 'transparent'}
        stroke={active ? '#FF4D5E' : 'rgba(130, 140, 165, 0.35)'}
        strokeWidth="1"
      />
    </svg>
  );
});

export const TarotCardBackSvg = memo(function TarotCardBackSvg({ compact = false }: { compact?: boolean }) {
  return (
    <svg
      viewBox="0 0 64 96"
      className={`v3-tarot-back ${compact ? 'is-compact' : ''}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="v3TarotBg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#141A2E" />
          <stop offset="50%" stopColor="#0C1020" />
          <stop offset="100%" stopColor="#19142A" />
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="61" height="93" rx="5" fill="url(#v3TarotBg)" stroke="#B69150" strokeWidth="1.6" />
      <rect x="6" y="6" width="52" height="84" rx="3" fill="none" stroke="rgba(212,178,110,0.45)" strokeWidth="1" />
      <circle cx="32" cy="48" r="17" fill="none" stroke="#C9A45C" strokeWidth="1.2" strokeDasharray="3 2" />
      <polygon points="32,25 46,48 32,71 18,48" fill="none" stroke="rgba(220,192,130,0.75)" strokeWidth="1.2" />
      <circle cx="32" cy="48" r="5" fill="rgba(212,178,110,0.28)" stroke="#E5C784" strokeWidth="1.1" />
      <circle cx="32" cy="15" r="2" fill="#C9A45C" />
      <circle cx="32" cy="81" r="2" fill="#C9A45C" />
    </svg>
  );
});

export const ManaCrystalPip = memo(function ManaCrystalPip({ filled }: { filled: boolean }) {
  return (
    <span
      className={`v3-mana-pip ${filled ? 'is-filled' : 'is-empty'}`}
      aria-hidden="true"
    />
  );
});
