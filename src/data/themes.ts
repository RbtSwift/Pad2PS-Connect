export type NeonThemeId =
  | 'neon-pink'
  | 'ps2-blue'
  | 'cyber-purple'
  | 'matrix-green'
  | 'gow-red';

export interface NeonTheme {
  id: NeonThemeId;
  hex: string;
  rgb: string;
}

export const NEON_THEMES: NeonTheme[] = [
  {
    id: 'neon-pink',
    hex: '#FF2E93',
    rgb: '255, 46, 147',
  },
  {
    id: 'ps2-blue',
    hex: '#3B82F6',
    rgb: '59, 130, 246',
  },
  {
    id: 'cyber-purple',
    hex: '#A855F7',
    rgb: '168, 85, 247',
  },
  {
    id: 'matrix-green',
    hex: '#10B981',
    rgb: '16, 185, 129',
  },
  {
    id: 'gow-red',
    hex: '#EF4444',
    rgb: '239, 68, 68',
  },
];

export const DEFAULT_THEME_ID: NeonThemeId = 'neon-pink';

export function getThemeById(id: string | null): NeonTheme {
  return NEON_THEMES.find((t) => t.id === id) ?? NEON_THEMES[0];
}

export function buildConnectFaviconDataUri(accentHex = '#FF2E93'): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" fill="none">
  <rect x="2" y="2" width="36" height="36" rx="10" fill="#121216" stroke="${accentHex}" stroke-width="1.8"/>
  <rect x="7.5" y="11" width="17" height="12.5" rx="2.6" fill="#0B0B0F" stroke="#FAFAFA" stroke-width="1.7"/>
  <path d="M16 23.5V26.2M12.2 26.5H19.8" stroke="#A1A1AA" stroke-width="1.6" stroke-linecap="round"/>
  <circle cx="26.4" cy="13.4" r="1.2" fill="${accentHex}"/>
  <path d="M26.4 10.4C28.1 10.4 29.4 11.7 29.4 13.4" stroke="#FAFAFA" stroke-width="1.5" stroke-linecap="round"/>
  <path d="M26.4 7.5C29.7 7.5 32.3 10.1 32.3 13.4" stroke="${accentHex}" stroke-width="1.6" stroke-linecap="round"/>
  <rect x="20.2" y="15.2" width="13.4" height="17.6" rx="3.4" fill="#121216"/>
  <rect x="21.8" y="16.8" width="10.2" height="14.4" rx="2.5" fill="#0B0B0F" stroke="${accentHex}" stroke-width="1.8"/>
</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export function applyNeonThemeToDocument(theme: NeonTheme): void {
  if (typeof document === 'undefined') {
    return;
  }
  const root = document.documentElement;
  root.style.setProperty('--accent-color', theme.hex);
  root.style.setProperty('--accent-rgb', theme.rgb);
  root.style.setProperty(
    '--accent-glow',
    `0 0 18px rgba(${theme.rgb}, 0.42), 0 0 4px rgba(${theme.rgb}, 0.55)`
  );

  let link = document.getElementById('pad2ps-favicon') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.id = 'pad2ps-favicon';
    link.rel = 'icon';
    link.type = 'image/svg+xml';
    document.head.appendChild(link);
  }
  link.href = buildConnectFaviconDataUri(theme.hex);
}
