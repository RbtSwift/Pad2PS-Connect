# 🔗 Pad2PS Connect (`v1.0.5`)

Integração em rede local (Wi-Fi/LAN) entre **PC (Linux/Windows)** e **Android**, 100% offline e sem custo:
descoberta automática de dispositivos, pareamento por código verificado (SAS) ou QR Code com criptografia,
transferência real de arquivos e links, clipboard sincronizado, espelhamento de notificações e chamadas,
ping de latência, alarme de localização e ficha técnica real do dispositivo.

- App ID: `com.rbtswift.pad2psconnect`
- App web: React 19 + Vite + Tailwind 4
- Desktop: Electron 45 + electron-builder 26 (AppImage, `.deb`, `.rpm`, Flatpak, `.exe`)
- Android: Capacitor 6 + plugin nativo Java (APK/AAB)

---

## ✨ Recursos principais

- **Pareamento seguro sem PIN antecipado:** o código de 6 dígitos é derivado do handshake ECDH da sessão
  e só aparece após o Dispositivo A receber `pair_request_ack` do Dispositivo B por TCP real. A conclusão
  exige confirmação nos dois aparelhos.
- **QR Code com token:** o QR carrega o IP real da interface Wi-Fi, a porta TCP ativa, `deviceId`,
  `deviceName` e um `pairToken` de sessão — escanear conclui o pareamento automaticamente.
- **Leitor nativo no Android:** CameraX + ZXing com permissão `CAMERA` em tempo de execução (jsQR fica
  como fallback web).
- **Transferências reais por stream** com progresso e verificação SHA-256 no destino.
- **Clipboard, links, ping, alarme, teclado/atalhos e controle de mídia** entre os aparelhos pareados.
- **Notificações espelhadas, chamadas e SMS** no Android via serviços nativos.
- **Ficha técnica real** (SO, CPU, RAM, GPU, disco, placa, bateria) e exportação `.txt`/`.pdf` em
  `Downloads/Pad2PS-Connect`.
- **16 módulos ativáveis individualmente**, incluindo os cinco opcionais da Fase 2:
  - **Gerenciador de Tarefas:** processos reais com PID, CPU (%) e RAM (MB), filtro por nome, ordenação por
    CPU/RAM e encerramento com `SIGTERM` ou forçado com `SIGKILL`/`taskkill /F` (com confirmação).
  - **Energia & Sessão:** MAC e broadcast capturados no pareamento, Magic Packet UDP 9 (acorda o PC
    desligado), bloquear, suspender, reiniciar, desligar e timer de desligamento de 15/30/60 min.
  - **Localizador & Lanterna:** flash da câmera no Android (`CameraManager`) ligado, desligado ou piscando,
    alerta em tela cheia com mensagem personalizada sobre a tela de bloqueio e alerta sonoro no PC.
  - **Mixer de Áudio por Aplicativo:** fluxos do PipeWire/PulseAudio com volume e mudo independentes por
    programa.
  - **Notificações com Ações Rápidas:** Responder (`RemoteInput`), Marcar como lida e Dispensar executados no
    celular pelo Desktop.

---

## 📁 Estrutura do repositório

```text
src/                      interface React; connectService fala com o bridge nativo
desktop/                  shell Electron + camada de rede em Node (desktop/lan)
android/                  projeto Capacitor; android/android contém o plugin Java
scripts/                  empacotamento (.deb/.rpm e Flatpak)
docs/                     arquitetura/manutenção e lojas/pendências
```

| Arquivo | Papel |
|---|---|
| `src/services/connectService.ts` | única porta de entrada da UI; persiste preferências e traduz eventos nativos |
| `src/services/lanProtocol.ts` | contrato da API do bridge e constantes do protocolo |
| `src/services/reportExport.ts` | geração de PDF 1.4 e base64 (sem dependências) |
| `desktop/electron-main.cjs` | janela, IPC, clipboard do sistema, notificações, downloads |
| `desktop/lan/discovery.cjs` | anúncio/escuta UDP 1716 (broadcast + multicast 239.255.42.99) |
| `desktop/lan/session.cjs` | handshake, `pair_request`/`pair_request_ack`, quadros cifrados, arquivos |
| `desktop/lan/crypto.cjs` | ECDH P-256, HKDF-SHA256, AES-256-GCM, HMAC do transcript e SAS |
| `desktop/lan/service.cjs` | orquestração (pareamento, sessões, specs, ações remotas) |
| `android/.../LanEngine.java` | equivalente Android: UDP, TCP, clipboard, alarme, MediaStore |
| `android/.../LanSession.java` | sessão Java espelhando o protocolo |
| `android/.../QrScannerActivity.java` | leitor nativo CameraX + ZXing |
| `android/.../PairingActionReceiver.java` | botões Aceitar/Recusar da notificação de pareamento |

---

## 📡 Protocolo v1

- **Descoberta:** UDP `1716`. Cada app anuncia a cada 4 s (identidade, tipo, sistema, porta TCP, impressão
  digital) para broadcast e multicast; entradas expiram em 12 s. **Nenhum PIN é anunciado.**
- **Transporte:** TCP `1716` (mesma porta do UDP, com fallback dinâmico se estiver ocupada). Cada mensagem
  é uma linha JSON.
- **Handshake:** ECDH P-256 efêmero → HKDF-SHA256 → AES-256-GCM. Dispositivo já pareado prova posse da
  chave com HMAC-SHA256 sobre o transcript.
- **Pareamento (SAS):** o iniciador envia `pair_request` (com o `pairToken` opcional do QR) e o respondedor
  responde `pair_request_ack`. Só então os dois derivam o **mesmo código de 6 dígitos** do transcript
  (`HMAC-SHA256(transcript, "pad2ps-connect-sas-v1")`), exibido em modal + notificação do sistema. Cada
  lado confirma com `pair:accept`; a chave de pareamento (32 bytes) só é enviada pelo respondedor em
  `pair:reply` depois das duas confirmações.
- **Mensagens:** `ping/pong`, `clipboard`, `url`, `alarm`, `alarm:stop`, `input`, `shortcut`, `media`,
  `command`, `sms`, `notification`, `call`, `slide`, `specs:request/specs`, `filedownload`,
  `file:offer/accept/reject/chunk/end/cancel`.
- **Módulos da Fase 2:** `task:list`, `task:kill`, `power:info`, `power:wol`, `power:session`,
  `finder:torch`, `finder:alert`, `audio:mixer`, `audio:stream`, `rich:action` — todos com `id`/`module`
  e ACK. O formato completo de cada payload está em
  [`docs/ARQUITETURA_E_MANUTENCAO.md`](docs/ARQUITETURA_E_MANUTENCAO.md).
- **Arquivos:** blocos base64 de 32 KB com progresso real e SHA-256 no destino. No PC vão para
  `~/Downloads/Pad2PS Connect`; no Android para `Download/Pad2PS Connect` (MediaStore) ou pasta privada
  quando não há permissão de armazenamento.

Nenhum dado sai da rede local: não existe servidor, conta ou telemetria.

---

## 📥 Download

- **GitHub Releases:** [versão mais recente](https://github.com/RbtSwift/Pad2PS-Connect/releases)
- Assets: `.AppImage`, `.deb`, `.rpm`, `.flatpak`, `Setup.exe`, `Portable.exe`, `Android.apk`, `Android.aab`

As notas de cada versão ficam em [`RELEASE_NOTES.md`](RELEASE_NOTES.md), sempre em **português (Brasil) e inglês**.

---

## 🚀 Como compilar localmente

```bash
npm install
npm run lint            # tsc --noEmit
npm run build           # build web (dist/)

npm run desktop:pack:linux   # AppImage + .deb + .rpm
npm run desktop:pack:win     # Setup.exe + Portable.exe (wine no Linux)
npm run desktop:flatpak      # .flatpak (flatpak-builder)

npm run android:apk     # APK release
npm run android:aab     # AAB release
```

Detalhes, armadilhas e checklist completo: [`MANUAL_EMPACOTAMENTO.md`](MANUAL_EMPACOTAMENTO.md).

---


## Fase 3 — streaming e exploração remota (1.0.5)

Quatro módulos novos fecham o gerenciador em **20 módulos** (os três de streaming vêm
desligados por padrão):

| Módulo | O que faz | Requisitos |
| --- | --- | --- |
| **Navegador de Arquivos Remoto** | Navega, baixa, envia, cria pasta, renomeia e exclui nos dois sentidos PC ↔ Android pela sessão cifrada | Android: permissão de arquivos; PC: sandbox na pasta pessoal |
| **Áudio sem Fio (PC → Celular)** | Som do sistema em tempo real no celular/fones Bluetooth, com modo baixa latência (20 ms) ou estável (60 ms), bitrate visível | Linux: `pipewire-pulse` (`parec`) |
| **Câmera e Microfone do Celular** | Webcam e mic do celular no PC via WebRTC P2P, preview, 720p/1080p e microfone virtual | Linux: `pipewire-pulse`; opcional `v4l2loopback` |
| **Segunda Tela / Espelhamento** | Tela ou janela do PC no celular em paisagem, 720p/1080p, 30/60 FPS, toque controlando o cursor | Wayland: portal PipeWire; `ydotool`/`xdotool` para o cursor |

Todos passam pelo gate do barramento: com o módulo desligado o par responde `module_disabled`
e nenhum quadro de mídia circula. A sinalização WebRTC viaja na sessão TCP 1716 já cifrada;
o áudio do sistema usa UDP 1717 apenas na rede local.

## 🇬🇧 English

**Pad2PS Connect 1.0.5** is a fully offline local-network (Wi-Fi/LAN) bridge between **Linux/Windows PCs**
and **Android**: automatic discovery on UDP `1716`, authenticated TCP sessions (ECDH P-256 + AES-256-GCM,
6-digit SAS or QR pairing), streamed file transfers, clipboard, media control, notifications, SMS, real
hardware specs and a per-module gate enforced in the native backend.

### Optional Phase 2 modules (16 modules total)

- **Task & Process Manager** — lists real processes with PID, CPU (%) and RAM (MB); filter by name, sort by
  CPU or memory and terminate with `SIGTERM` or force with `SIGKILL` / `taskkill /F` after confirmation.
- **Power & Session** — MAC/broadcast captured during pairing, Wake-on-LAN Magic Packet on UDP `9` (works
  while the PC is suspended or off), lock, suspend, restart, shut down and a 15/30/60-minute shutdown timer.
- **Device Finder & Torch** — Android camera flash on/off/blinking through `CameraManager`, a fullscreen
  alert with a custom message above the lock screen and an audible/visual alert on the PC.
- **Per-App Audio Mixer** — PipeWire/PulseAudio sink inputs with independent volume and mute per application.
- **Notifications with Quick Actions** — Reply (`RemoteInput`), mark as read and dismiss executed on the phone
  from the desktop; dismissing removes the notification on both devices.

All five are registered as `taskManager`, `powerSession`, `deviceFinder`, `appAudioMixer` and
`richNotifications`, can be toggled individually in **Settings → Modules (16/16)** and refuse packets with
`module_disabled` when disabled.

### Wire format (TCP 1716)

```json
{"t":"task:list","id":"a-...","module":"taskManager"}
{"t":"task:kill","id":"a-...","module":"taskManager","pid":4242,"force":true}
{"t":"power:info","id":"a-...","module":"powerSession"}
{"t":"power:wol","id":"a-...","module":"powerSession","mac":"AA:BB:CC:DD:EE:FF","broadcast":"192.168.1.255"}
{"t":"power:session","id":"a-...","module":"powerSession","action":"timer","minutes":30}
{"t":"finder:torch","id":"a-...","module":"deviceFinder","on":true,"blink":false}
{"t":"finder:alert","id":"a-...","module":"deviceFinder","message":"Where are you?","durationMs":30000}
{"t":"audio:mixer","id":"a-...","module":"appAudioMixer"}
{"t":"audio:stream","id":"a-...","module":"appAudioMixer","index":12,"volume":40,"muted":false}
{"t":"rich:action","id":"a-...","module":"richNotifications","notifId":"0|com.whatsapp|42","package":"com.whatsapp","actionIndex":0,"replyText":"on my way"}
```

Every action answers with `{"t":"ack","id","module","action","ok","result","error"}`. Platform gaps are
explicit: Android returns `requires_desktop` for processes, session control and the per-app mixer; the PC
returns `torch_requires_camera_device`, `rich_action_requires_phone` and `sms_requires_phone`.

### Build and verify

```bash
npm install
npm run lint                     # tsc --noEmit
npm run build                    # web bundle
desktop: npm run pack:linux      # AppImage + .deb + .rpm
npm run desktop:flatpak          # .flatpak (stable branch)
npm run android:apk && npm run android:aab
node scripts/test-lan-modules.mjs # two real services over TCP 1716, 36 checks
```

Full payload reference, invariants and maintenance routine:
[`docs/ARQUITETURA_E_MANUTENCAO.md`](docs/ARQUITETURA_E_MANUTENCAO.md).

---

## 📚 Guias do projeto

- [`docs/ARQUITETURA_E_MANUTENCAO.md`](docs/ARQUITETURA_E_MANUTENCAO.md) — mapa do código, invariantes do
  protocolo e rotina de manutenção (ponto de partida para outra IA/pessoa continuar o trabalho).
- [`docs/GUIA_LOJAS_E_PENDENCIAS.md`](docs/GUIA_LOJAS_E_PENDENCIAS.md) — canais de distribuição, segredos
  esperados e pendências conhecidas.
- [`MANUAL_EMPACOTAMENTO.md`](MANUAL_EMPACOTAMENTO.md) — empacotamento passo a passo por plataforma.
- [`RELEASE_NOTES.md`](RELEASE_NOTES.md) — notas de release em PT-BR e inglês.

---

## 📄 Créditos e licença

Desenvolvido por **Pad2PS (Ravi Rosa)** — `pad2ps@eusolravi.com.br`
Repositório oficial: [https://github.com/RbtSwift/Pad2PS-Connect](https://github.com/RbtSwift/Pad2PS-Connect)
Licença MIT.

## Phase 3 — streaming and remote exploration (1.0.5)

Four new modules bring the manager to **20 modules** (the three streaming ones start
disabled):

| Module | What it does | Requirements |
| --- | --- | --- |
| **Remote File Browser** | Browse, download, upload, create, rename and delete in both directions PC ↔ Android over the encrypted session | Android: all-files access; PC: home-folder sandbox |
| **Wireless Audio (PC → Phone)** | Real-time system audio on the phone/Bluetooth headphones, low-latency (20 ms) or stable (60 ms), visible bitrate | Linux: `pipewire-pulse` (`parec`) |
| **Phone Camera & Microphone** | Phone webcam and mic on the PC over LAN WebRTC with preview, 720p/1080p and a virtual microphone | Linux: `pipewire-pulse`; optional `v4l2loopback` |
| **Second Screen / Mirroring** | PC screen or window mirrored to the phone in landscape at 720p/1080p, 30/60 FPS, touch controlling the cursor | Wayland: PipeWire portal; `ydotool`/`xdotool` for the pointer |

Every action is gated on both ends: with the module off the peer answers `module_disabled`
and no media frame flows. The WebRTC handshake rides the encrypted TCP 1716 session while
system audio uses UDP 1717 on the local network only.
