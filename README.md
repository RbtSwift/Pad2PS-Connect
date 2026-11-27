<div align="center">

<img src="https://www.pad2ps.com.br/logos/connect-logo.svg" alt="Pad2PS Connect" width="104" />

# Pad2PS Connect

**Ponte local entre PC e Android: arquivos, área de transferência, mídia, comandos e streaming — sem nuvem.**

[![Versão](https://img.shields.io/badge/vers%C3%A3o-1.0.5-EC4899?style=flat-square)](https://github.com/RbtSwift/Pad2PS-Connect/releases/latest)
[![Licença](https://img.shields.io/badge/licen%C3%A7a-MIT-A855F7?style=flat-square)](LICENSE)
[![Plataformas](https://img.shields.io/badge/plataformas-Linux%20%C2%B7%20Windows%20%C2%B7%20Android-121218?style=flat-square)](#-português)
[![Portal](https://img.shields.io/badge/portal-pad2ps.com.br-F472B6?style=flat-square)](https://pad2ps.com.br/connect)

[Português](#-português) · [English](#-english)

</div>

---

## 🇧🇷 Português

### Visão geral & ecossistema Pad2PS

O **Pad2PS Connect** cria uma ponte direta na sua rede local (Wi-Fi/LAN) entre **PC (Linux/Windows)** e
**Android**, sem servidor, conta obrigatória ou telemetria: descoberta automática, pareamento verificado,
transferência real de arquivos, clipboard sincronizado, controle de mídia, comandos remotos e uma suíte de
streaming entre os aparelhos.

Ele faz parte da suíte gratuita e open-source **Pad2PS**, junto de:

- **[Pad2PS Controller](https://github.com/RbtSwift/Pad2PS-Controller)** — testador e tradutor visual de controles.
- **[Pad2PS Launcher](https://github.com/RbtSwift/Pad2PS-Launcher)** — central de jogos estilo console.
- **[Pad2PS Dock](https://github.com/RbtSwift/Pad2PS-Dock)** — dock modular para GNOME Shell.

Portal oficial: **[pad2ps.com.br](https://pad2ps.com.br)** · App ID: `com.rbtswift.pad2psconnect`

### Principais recursos

- **Pareamento seguro sem PIN antecipado:** o código de 6 dígitos é derivado do handshake ECDH da sessão e só
  aparece depois do `pair_request_ack` recebido por TCP real; a conclusão exige confirmação nos dois aparelhos.
- **QR Code com token:** carrega IP real, porta TCP ativa, `deviceId`, `deviceName` e um `pairToken` de sessão —
  escanear conclui o pareamento (leitor nativo CameraX + ZXing no Android, jsQR como fallback web).
- **Transferências reais por stream**, com progresso e verificação SHA-256 no destino.
- **Clipboard, links, ping, alarme, teclado/atalhos e controle de mídia** entre os aparelhos pareados.
- **Notificações espelhadas, chamadas e SMS** no Android via serviços nativos.
- **Ficha técnica real** (SO, CPU, RAM, GPU, disco, placa, bateria) com exportação `.txt`/`.pdf`.
- **20 módulos ativáveis individualmente**, incluindo gerenciador de tarefas, energia/Wake-on-LAN, localizador
  e lanterna, mixer de áudio por aplicativo e notificações com ações rápidas.
- **Fase 3 — streaming e exploração remota:** navegador de arquivos bidirecional, áudio do PC no celular,
  câmera e microfone do celular no PC e espelhamento de tela com toque controlando o cursor.

#### Fase 3 em detalhe (1.0.5)

| Módulo | O que faz | Requisitos |
| --- | --- | --- |
| **Navegador de Arquivos Remoto** | Navega, baixa, envia, cria pasta, renomeia e exclui nos dois sentidos PC ↔ Android pela sessão cifrada | Android: permissão de arquivos; PC: sandbox na pasta pessoal |
| **Áudio sem Fio (PC → Celular)** | Som do sistema em tempo real no celular/fones Bluetooth, com modo baixa latência (20 ms) ou estável (60 ms) | Linux: `pipewire-pulse` (`parec`) |
| **Câmera e Microfone do Celular** | Webcam e microfone do celular no PC via WebRTC P2P, com preview, 720p/1080p e microfone virtual | Linux: `pipewire-pulse`; opcional `v4l2loopback` |
| **Segunda Tela / Espelhamento** | Tela ou janela do PC no celular em paisagem, 720p/1080p, 30/60 FPS, toque controlando o cursor | Wayland: portal PipeWire; `ydotool`/`xdotool` para o cursor |

Os três módulos de streaming nascem **desativados**. Com o módulo desligado, o par responde `module_disabled`
e nenhum quadro de mídia circula. A sinalização WebRTC viaja na sessão TCP `1716` já cifrada; o áudio do
sistema usa UDP `1717` apenas na rede local.

### Instalação & atualizações

**1. Site oficial e GitHub Releases (recomendado)**

- Portal: **[pad2ps.com.br/connect](https://pad2ps.com.br/connect)**
- Releases: **[github.com/RbtSwift/Pad2PS-Connect/releases](https://github.com/RbtSwift/Pad2PS-Connect/releases)**

| Plataforma | Formatos |
| --- | --- |
| Linux | `.AppImage`, `.deb`, `.rpm`, `.flatpak`, `.tar.gz` |
| Windows | `Setup.exe`, `Portable.exe` |
| Android | `.apk`, `.aab` e atualizações via **Obtainium** |

**2. Android com Obtainium**

[Adicionar Pad2PS Connect ao Obtainium](https://apps.obtainium.imranr.dev/redirect.html?r=obtainium://add/https://github.com/RbtSwift/Pad2PS-Connect)
— o aplicativo acompanha cada release automaticamente.

**3. Requisitos opcionais no Linux (streaming)**

```bash
# Fedora
sudo dnf install pipewire-pulseaudio ydotool v4l2loopback

# Debian / Ubuntu
sudo apt install pipewire-pulse ydotool v4l2loopback-dkms
```

O módulo de câmera só cria a webcam virtual quando `v4l2loopback` está disponível; caso contrário a interface
exibe a instrução de instalação. No Windows, a captura de áudio do sistema por loopback WASAPI responde
explicitamente `wasapi_loopback_nao_suportado` quando não há suporte.

### Desenvolvimento & compilação local

```bash
npm install
npm run lint               # tsc --noEmit
npm run build              # build web (dist/)

npm run desktop:pack:linux # AppImage + .deb + .rpm
npm run desktop:pack:win   # Setup.exe + Portable.exe (wine no Linux)
npm run desktop:flatpak    # .flatpak

npm run android:apk        # APK release
npm run android:aab        # AAB release

node scripts/test-lan-modules.mjs   # 45 verificações de protocolo/módulos
```

A assinatura Android usa a keystore oficial do ecossistema (`CN=Pad2PS Admin`) via `signing.properties`
(ignorado pelo Git) ou variáveis `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` e `ANDROID_KEY_PASSWORD`.

**Guias do projeto**

- [`docs/ARQUITETURA_E_MANUTENCAO.md`](docs/ARQUITETURA_E_MANUTENCAO.md) — mapa do código, invariantes do protocolo e rotina de manutenção.
- [`docs/GUIA_LOJAS_E_PENDENCIAS.md`](docs/GUIA_LOJAS_E_PENDENCIAS.md) — canais de distribuição e pendências.
- [`MANUAL_EMPACOTAMENTO.md`](MANUAL_EMPACOTAMENTO.md) — empacotamento passo a passo.
- [`RELEASE_NOTES.md`](RELEASE_NOTES.md) — notas de release em PT-BR e inglês.

### Comunidade, suporte & créditos

- **Discord:** [discord.gg/TWfKNvGkcj](https://discord.gg/TWfKNvGkcj)
- **Issues:** [github.com/RbtSwift/Pad2PS-Connect/issues](https://github.com/RbtSwift/Pad2PS-Connect/issues)
- **Portal:** [pad2ps.com.br](https://pad2ps.com.br) · **X:** [@Pad2PS](https://x.com/Pad2PS) · **Paçoca:** [@Pad2PS](https://pacoca.net/@Pad2PS)
- **Contato:** [contato@pad2ps.com.br](mailto:contato@pad2ps.com.br)

Desenvolvido por **Pad2PS (Ravi Rosa)** sob licença **MIT**. Projeto independente, sem vínculo oficial com
Google, Sony Interactive Entertainment, Microsoft ou Nintendo. Nenhum dado sai da rede local: não existe
servidor, conta ou telemetria.

---

## 🇬🇧 English

### Overview & Pad2PS ecosystem

**Pad2PS Connect** builds a direct bridge on your local network (Wi-Fi/LAN) between **PC (Linux/Windows)** and
**Android**, with no server, mandatory account or telemetry: automatic discovery, verified pairing, real file
transfers, synced clipboard, media control, remote commands and a streaming suite between devices.

It is part of the free, open-source **Pad2PS** suite, alongside:

- **[Pad2PS Controller](https://github.com/RbtSwift/Pad2PS-Controller)** — gamepad tester and visual translator.
- **[Pad2PS Launcher](https://github.com/RbtSwift/Pad2PS-Launcher)** — console-style game hub.
- **[Pad2PS Dock](https://github.com/RbtSwift/Pad2PS-Dock)** — modular GNOME Shell dock.

Official portal: **[pad2ps.com.br](https://pad2ps.com.br)** · App ID: `com.rbtswift.pad2psconnect`

### Highlights

- **Secure pairing without an upfront PIN:** the 6-digit code is derived from the session ECDH handshake and only
  appears after `pair_request_ack` arrives over a real TCP connection; both devices must confirm.
- **Token-based QR code:** carries the real Wi-Fi IP, active TCP port, `deviceId`, `deviceName` and a session
  `pairToken` — scanning completes pairing (native CameraX + ZXing reader on Android, jsQR web fallback).
- **Real streamed transfers** with progress and SHA-256 verification at the destination.
- **Clipboard, links, ping, alarm, keyboard shortcuts and media control** between paired devices.
- **Mirrored notifications, calls and SMS** on Android through native services.
- **Real hardware report** (OS, CPU, RAM, GPU, disk, board, battery) with `.txt`/`.pdf` export.
- **20 individually toggleable modules**, including task manager, power/Wake-on-LAN, device finder and torch,
  per-app audio mixer and notifications with quick actions.
- **Phase 3 — streaming and remote exploration:** bidirectional file browser, PC audio on the phone, phone camera
  and microphone on the PC, and screen mirroring with touch-to-pointer control.

#### Phase 3 in detail (1.0.5)

| Module | What it does | Requirements |
| --- | --- | --- |
| **Remote File Browser** | Browse, download, upload, create, rename and delete both ways over the encrypted session | Android: file access; PC: home-folder sandbox |
| **Wireless Audio (PC → Phone)** | Real-time system audio on the phone/Bluetooth headphones, low-latency (20 ms) or stable (60 ms) | Linux: `pipewire-pulse` (`parec`) |
| **Phone Camera & Microphone** | Phone webcam and mic on the PC through LAN WebRTC, with preview, 720p/1080p and a virtual microphone | Linux: `pipewire-pulse`; optional `v4l2loopback` |
| **Second Screen / Mirroring** | PC screen or window mirrored to the phone in landscape at 720p/1080p, 30/60 FPS, touch controlling the cursor | Wayland: PipeWire portal; `ydotool`/`xdotool` for the pointer |

All three streaming modules start **disabled**. With a module off, the peer answers `module_disabled` and no media
frame flows. WebRTC signalling rides the encrypted TCP `1716` session; system audio uses UDP `1717` on the local
network only.

### Installation & updates

**1. Official website and GitHub Releases (recommended)**

- Portal: **[pad2ps.com.br/connect](https://pad2ps.com.br/connect)**
- Releases: **[github.com/RbtSwift/Pad2PS-Connect/releases](https://github.com/RbtSwift/Pad2PS-Connect/releases)**

| Platform | Formats |
| --- | --- |
| Linux | `.AppImage`, `.deb`, `.rpm`, `.flatpak`, `.tar.gz` |
| Windows | `Setup.exe`, `Portable.exe` |
| Android | `.apk`, `.aab` and updates through **Obtainium** |

**2. Android with Obtainium**

[Add Pad2PS Connect to Obtainium](https://apps.obtainium.imranr.dev/redirect.html?r=obtainium://add/https://github.com/RbtSwift/Pad2PS-Connect)
— the app follows every release automatically.

**3. Optional Linux requirements (streaming)**

```bash
# Fedora
sudo dnf install pipewire-pulseaudio ydotool v4l2loopback

# Debian / Ubuntu
sudo apt install pipewire-pulse ydotool v4l2loopback-dkms
```

The camera module only creates the virtual webcam when `v4l2loopback` is available; otherwise the interface shows
the installation hint. On Windows, system-audio loopback capture explicitly answers
`wasapi_loopback_nao_suportado` when WASAPI loopback is unavailable.

### Development & local builds

```bash
npm install
npm run lint               # tsc --noEmit
npm run build              # web bundle (dist/)

npm run desktop:pack:linux # AppImage + .deb + .rpm
npm run desktop:pack:win   # Setup.exe + Portable.exe (wine on Linux)
npm run desktop:flatpak    # .flatpak

npm run android:apk        # release APK
npm run android:aab        # release AAB

node scripts/test-lan-modules.mjs   # 45 protocol/module checks
```

Android releases are signed with the shared ecosystem keystore (`CN=Pad2PS Admin`) through the git-ignored
`signing.properties` or the `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`
environment variables.

**Project guides**

- [`docs/ARQUITETURA_E_MANUTENCAO.md`](docs/ARQUITETURA_E_MANUTENCAO.md) — code map, protocol invariants and maintenance routine.
- [`docs/GUIA_LOJAS_E_PENDENCIAS.md`](docs/GUIA_LOJAS_E_PENDENCIAS.md) — distribution channels and open items.
- [`MANUAL_EMPACOTAMENTO.md`](MANUAL_EMPACOTAMENTO.md) — step-by-step packaging.
- [`RELEASE_NOTES.md`](RELEASE_NOTES.md) — release notes in PT-BR and English.

### Community, support & credits

- **Discord:** [discord.gg/TWfKNvGkcj](https://discord.gg/TWfKNvGkcj)
- **Issues:** [github.com/RbtSwift/Pad2PS-Connect/issues](https://github.com/RbtSwift/Pad2PS-Connect/issues)
- **Portal:** [pad2ps.com.br](https://pad2ps.com.br) · **X:** [@Pad2PS](https://x.com/Pad2PS) · **Paçoca:** [@Pad2PS](https://pacoca.net/@Pad2PS)
- **Contact:** [contato@pad2ps.com.br](mailto:contato@pad2ps.com.br)

Built by **Pad2PS (Ravi Rosa)** under the **MIT** license. Independent project, not affiliated with Google, Sony
Interactive Entertainment, Microsoft or Nintendo. No data leaves your local network: there is no server, account
or telemetry.
