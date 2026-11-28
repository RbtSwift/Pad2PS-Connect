# Pad2PS Connect 1.0.6 — nova identidade visual

Atualização focada na identidade visual: todos os ícones do ecossistema passaram a usar a arte oficial.

## Novidades

- Ícone do aplicativo atualizado no Desktop (`.png`, `.ico`, `icon-256`), no Flatpak e nos pacotes `.deb`/`.rpm`.
- Android: ícones adaptativos novos (fundo em degradê + glifo de dispositivos), ícone redondo e telas de abertura (splash) refeitas.
- Versão **1.0.6** (`versionCode 7`).

# Pad2PS Connect 1.0.6 (English) — new visual identity

Visual-identity release: every icon now uses the official artwork.

## What's new

- Updated app icon for Desktop (`.png`, `.ico`, `icon-256`), Flatpak, and `.deb`/`.rpm` packages.
- Android: new adaptive icons (gradient background + devices glyph), round icon, and reworked splash screens.
- Version **1.0.6** (`versionCode 7`).

# Pad2PS Connect 1.0.5 — Fase 3: streaming e exploração remota

Esta release adiciona **4 módulos avançados** e fecha o gerenciador em **20 módulos**.
Os três módulos de streaming nascem **desligados por padrão** (bateria/CPU) e nenhum
pacote de mídia circula enquanto estiverem desativados.

## Novidades

### 📂 Navegador de Arquivos Remoto (`remoteFileBrowser`)
- Navegação bidirecional PC ↔ Android pela sessão cifrada (TCP 1716): o Desktop vê
  Download, DCIM, Documents, Music e Pictures do celular; o celular vê a pasta pessoal do PC.
- Lista com nome, tamanho, data e ícone por tipo, busca, pastas raiz e navegação por nível.
- Baixar para `Downloads`, enviar arquivos, criar pasta, renomear e excluir com confirmação.
- Android usa `MANAGE_EXTERNAL_STORAGE` com botão claro para conceder o acesso quando faltar;
  o Desktop fica restrito à pasta pessoal (sem traversal).

### 🔊 Áudio sem Fio (`wirelessAudioSink`)
- Captura o monitor do PipeWire/PulseAudio (`parec`/`pw-record`) e envia PCM 16-bit 48 kHz
  por UDP (porta 1717) para reprodução em tempo real no celular e em fones Bluetooth.
- Qualidade **Baixa latência (20 ms)** ou **Estável (60 ms)**, com bitrate e porta visíveis.
- No Windows o loopback WASAPI responde erro explícito `wasapi_loopback_nao_suportado`.

### 📷 Câmera e Microfone do Celular (`remoteCameraMic`)
- Câmera frontal/traseira e microfone do celular via WebRTC P2P na LAN (sinalização na 1716).
- Preview no Desktop, troca de câmera, seleção 720p/1080p e microfone ligável/desligável.
- Microfone virtual no Linux: `module-null-sink` + `module-remap-source` (`Pad2PS Virtual Mic`)
  para usar em Discord, OBS, navegador e jogos.
- Verificação amigável do `v4l2loopback`, com instrução de `modprobe` quando ausente.

### 🖥️ Segunda Tela / Espelhamento (`screenMirror`)
- `desktopCapturer` + `getDisplayMedia` (PipeWire ScreenCast portal no Wayland) → WebRTC P2P.
- Escolha de tela/janela, 720p/1080p, 30/60 FPS, tela cheia e paisagem no celular.
- Toque na tela do celular mapeado para o cursor do PC (ydotool/xdotool), opcional.

## Segurança
- Gate autoritativo nos dois lados: `fs:*`, `audio:*`, `rtc:*` e `pointer:click` respondem
  `module_disabled` quando o módulo está desligado; a mídia nunca sai do aparelho antes disso.
- Navegador de arquivos sandboxado (home no Desktop, pastas públicas no Android).
- Sinalização WebRTC trafega cifrada; o áudio do sistema usa UDP só na rede local.

## Requisitos opcionais no Linux
- `pipewire-pulse` (ou `pulseaudio-utils`) para `parec`/`pactl`.
- `v4l2loopback` para webcam virtual (`sudo modprobe v4l2loopback exclusive_caps=1`).
- `ydotool` (Wayland) ou `xdotool` (X11) para o toque controlar o cursor.

## Verificação
- 45/45 verificações no barramento real (dois serviços em TCP local), `tsc` limpo,
  builds Web/Desktop/Android assinados com `CN=Pad2PS Admin`.

---

# Pad2PS Connect 1.0.5 (English) — Phase 3: streaming and remote exploration

Four advanced modules land here, bringing the manager to **20 modules**. All three
streaming modules start **disabled** and no media packet leaves the device until the
user enables them.

## Highlights
- **Remote File Browser** (`remoteFileBrowser`): two-way PC ↔ Android browsing over the
  encrypted 1716 session, with sizes, dates, type icons, search, roots, download to
  `Downloads`, upload, new folder, rename and confirmed delete. Android uses
  `MANAGE_EXTERNAL_STORAGE` with a clear grant button; the Desktop is sandboxed to the home folder.
- **Wireless Audio** (`wirelessAudioSink`): PipeWire/PulseAudio monitor capture
  (`parec`/`pw-record`) streamed as 48 kHz PCM over UDP 1717 to the phone and Bluetooth
  headphones, with low-latency (20 ms) or stable (60 ms) presets plus bitrate readout.
- **Phone Camera & Microphone** (`remoteCameraMic`): front/back camera and mic over LAN
  WebRTC P2P with Desktop preview, 720p/1080p, and a PipeWire virtual microphone
  (`Pad2PS Virtual Mic`) for Discord, OBS and games, plus `v4l2loopback` guidance.
- **Second Screen / Mirroring** (`screenMirror`): `desktopCapturer` + `getDisplayMedia`
  (Wayland PipeWire portal) mirrored to the phone in landscape at 720p/1080p and 30/60 FPS,
  with optional touch-to-cursor mapping via ydotool/xdotool.

## Security
Every `fs:*`, `audio:*`, `rtc:*` and `pointer:click` action is gated on both ends and
answered with `module_disabled` when off; the file browser is path-sandboxed and the
WebRTC handshake uses the existing encrypted session.

## Optional Linux packages
`pipewire-pulse` (parec/pactl), `v4l2loopback` for the virtual webcam, and
`ydotool`/`xdotool` for pointer control.

## Verification
45/45 bus checks against two real TCP services, clean `tsc`, signed Web/Desktop/Android
builds with the `CN=Pad2PS Admin` keystore.
