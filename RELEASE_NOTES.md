# Pad2PS Connect 1.1.0

A Fase 2 chega com **cinco módulos opcionais** e o barramento passa a ter **16 módulos** ativáveis
individualmente em Configurações → Módulos (16/16). Todos usam o mesmo envelope da 1.0.3 (`id` + `module`)
e respondem com ACK; módulo desativado continua recusando pacotes com `module_disabled`.

## Novos módulos

- **Gerenciador de Tarefas & Processos (`taskManager`)** — `ps` no Linux e `Win32_PerfFormattedData_PerfProc_Process`
  no Windows entregam PID, nome, CPU (%) e RAM (MB) reais. A interface filtra por nome, ordena por CPU/RAM e
  encerra o processo com `SIGTERM`, ou com `SIGKILL` / `taskkill /F` na opção forçada, sempre com confirmação.
- **Energia & Sessão / Wake-on-LAN (`powerSession`)** — o Desktop envia `power:info` logo após o `ready`, então o
  celular guarda MAC, IP e broadcast sozinho. O Magic Packet (UDP 9) acorda o PC suspenso ou desligado, e os botões
  Bloquear, Suspender, Reiniciar e Desligar usam `loginctl`/`systemctl` (Linux) ou `rundll32`/`shutdown` (Windows),
  com timer de 15/30/60 minutos e cancelamento.
- **Localizador Bidirecional & Lanterna (`deviceFinder`)** — flash da câmera no Android via `CameraManager`
  (`setTorchMode`) com modo piscante, alerta em tela cheia com mensagem personalizada sobre a tela de bloqueio
  (dispara o alarme no volume máximo) e alerta visual/sonoro no PC.
- **Mixer de Áudio por Aplicativo (`appAudioMixer`)** — lista os `sink-inputs` do PipeWire/PulseAudio com nome,
  volume e mudo, e ajusta cada aplicativo separadamente (`set-sink-input-volume` / `set-sink-input-mute`).
- **Notificações com Ações Rápidas (`richNotifications`)** — o `NotificationListenerService` agora publica a chave
  da notificação, o pacote, os títulos das `Notification.Action` e `canReply`. Responder (`RemoteInput`), Marcar
  como lida e Dispensar executam o `PendingIntent` no celular; dispensar remove a notificação nos dois aparelhos.

## Interface

- Grade e configurações passam a listar 16 módulos, com os novos cards no tema escuro/magenta do Connect.
- Strings completas em **Português (BR)** e **Inglês (US)**.
- Resultados reais na tela: lista de processos, endereço de rede, estados da lanterna, volumes por aplicativo e
  botões de ação das notificações.

## Protocolo (TCP 1716)

Novos quadros: `task:list`, `task:kill`, `power:info`, `power:wol`, `power:session`, `finder:torch`, `finder:alert`,
`audio:mixer`, `audio:stream`, `rich:action`. O payload completo de cada um está em
`docs/ARQUITETURA_E_MANUTENCAO.md`.

Limites por plataforma são explícitos no ACK: Android devolve `requires_desktop` para processos, sessão e mixer;
o PC devolve `torch_requires_camera_device`, `rich_action_requires_phone` e `sms_requires_phone`.

## Testes e build

- `node scripts/test-lan-modules.mjs` — dois serviços reais, pareamento SAS e **36/36 verificações**, incluindo os
  cinco módulos novos e o gate de módulos da Fase 2.
- `npm run lint` (tsc), `npm run build`, APK/AAB assinados com `CN=Pad2PS Admin` (`versionCode 5`) e pacotes
  Desktop Linux regenerados.

---

# Pad2PS Connect 1.1.0 (English)

Phase 2 ships **five optional modules**, bringing the bus to **16 individually toggleable modules**
(Settings → Modules, 16/16). They reuse the 1.0.3 envelope (`id` + `module`) and always answer with an ACK;
disabled modules still refuse packets with `module_disabled`.

## New modules

- **Task & Process Manager (`taskManager`)** — real processes with PID, name, CPU (%) and RAM (MB) from `ps`
  on Linux and `Win32_PerfFormattedData_PerfProc_Process` on Windows. Filter by name, sort by CPU or memory and
  terminate with `SIGTERM` or force with `SIGKILL` / `taskkill /F`, always behind a confirmation.
- **Power & Session / Wake-on-LAN (`powerSession`)** — the desktop sends `power:info` right after `ready`, so the
  phone stores MAC, IP and broadcast automatically. The UDP 9 Magic Packet wakes a suspended or powered-off PC,
  and Lock, Suspend, Restart and Shut Down use `loginctl`/`systemctl` (Linux) or `rundll32`/`shutdown` (Windows),
  plus a 15/30/60-minute shutdown timer with cancellation.
- **Device Finder & Torch (`deviceFinder`)** — Android camera flash through `CameraManager` (`setTorchMode`) with a
  blinking mode, a fullscreen alert with a custom message above the lock screen (rings at maximum volume) and a
  visual/audible alert on the PC.
- **Per-App Audio Mixer (`appAudioMixer`)** — lists PipeWire/PulseAudio sink inputs with app name, volume and mute,
  adjusting each application independently (`set-sink-input-volume` / `set-sink-input-mute`).
- **Notifications with Quick Actions (`richNotifications`)** — the `NotificationListenerService` now publishes the
  notification key, package, `Notification.Action` titles and `canReply`. Reply (`RemoteInput`), mark as read and
  dismiss execute the `PendingIntent` on the phone; dismissing removes the notification on both devices.

## Interface

- Module grid and settings list all 16 modules, with the new cards in the Connect dark/magenta theme.
- Complete **Portuguese (BR)** and **English (US)** strings.
- Real results on screen: process list, network address, torch state, per-app volumes and notification action buttons.

## Protocol (TCP 1716)

New frames: `task:list`, `task:kill`, `power:info`, `power:wol`, `power:session`, `finder:torch`, `finder:alert`,
`audio:mixer`, `audio:stream`, `rich:action`. Full payloads are documented in `docs/ARQUITETURA_E_MANUTENCAO.md`.

Platform gaps are explicit in the ACK: Android returns `requires_desktop` for processes, session control and the
mixer; the PC returns `torch_requires_camera_device`, `rich_action_requires_phone` and `sms_requires_phone`.

## Tests and build

- `node scripts/test-lan-modules.mjs` — two real services, SAS pairing and **36/36 checks**, including all five new
  modules and the Phase 2 module gate.
- `npm run lint` (tsc), `npm run build`, APK/AAB signed with `CN=Pad2PS Admin` (`versionCode 5`) and regenerated
  Linux desktop packages.
