export interface NeonTheme {
  id: string;
  name: string;
  hex: string;
  rgb: string;
}

export const NEON_THEMES: NeonTheme[] = [
  {
    id: 'neon-pink',
    name: 'Rosa Neon',
    hex: '#FF2E93',
    rgb: '255, 46, 147',
  },
  {
    id: 'ps2-blue',
    name: 'Azul PS2',
    hex: '#3B82F6',
    rgb: '59, 130, 246',
  },
  {
    id: 'cyber-purple',
    name: 'Roxo Cyberpunk',
    hex: '#A855F7',
    rgb: '168, 85, 247',
  },
  {
    id: 'matrix-green',
    name: 'Verde Matrix',
    hex: '#10B981',
    rgb: '16, 185, 129',
  },
  {
    id: 'gow-red',
    name: 'Vermelho Stark',
    hex: '#EF4444',
    rgb: '239, 68, 68',
  },
];

export const DEFAULT_THEME_ID = 'neon-pink';

export function getThemeById(id: string | null): NeonTheme {
  return NEON_THEMES.find((t) => t.id === id) ?? NEON_THEMES[0];
}

export function buildConnectFaviconDataUri(accentHex = '#FF2E93'): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none">
  <g transform="translate(-1.2 -1.2) scale(1.075)">
    <path d="M8.8 10.2C6.4 10.2 4.8 12.1 4.4 14.8L3.4 20.6C3.1 22.6 4.4 24.2 6.1 24.2C7.6 24.2 8.7 22.8 9.6 20.8C10.2 19.4 10.9 19 11.9 19.6C12.8 20.2 14.1 20.5 16 20.5C17.9 20.5 19.2 20.2 20.1 19.6C21.1 19 21.8 19.4 22.4 20.8C23.3 22.8 24.4 24.2 25.9 24.2C27.6 24.2 28.9 22.6 28.6 20.6L27.6 14.8C27.2 12.1 25.6 10.2 23.2 10.2C21.6 10.2 20.6 11 19.5 11.2H12.5C11.4 11 10.4 10.2 8.8 10.2Z" fill="#121216" stroke="${accentHex}" stroke-width="1.65" stroke-linejoin="round"/>
    <path d="M8.1 15.1H10.9M9.5 13.7V16.5" stroke="#FAFAFA" stroke-width="1.5" stroke-linecap="round"/>
    <circle cx="22.5" cy="13.2" r="1.05" fill="#34D399"/>
    <circle cx="24.2" cy="14.9" r="1.05" fill="#FB7185"/>
    <circle cx="22.5" cy="16.6" r="1.05" fill="#60A5FA"/>
    <circle cx="20.8" cy="14.9" r="1.05" fill="#F472B6"/>
    <text x="16" y="18" text-anchor="middle" fill="#FAFAFA" font-family="Arial Black, sans-serif" font-weight="900" font-size="8.5">2</text>
  </g>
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
