# Pad2PS Connect 1.0.3

Os 11 módulos deixam de ser apenas interface: cada pacote agora carrega `id` e `module`, executa o efeito
real no aparelho remoto e volta com **ACK** (`ok`, `result`, `error`) para a interface.

## O que passou a funcionar de verdade

- **Ping & alarme:** latência real e alarme audível no PC (WAV por `paplay`/`pw-play`/`aplay`, parando sozinho).
- **Comandos de terminal:** shell real no Desktop (`/bin/sh -lc`, `cmd /c` no Windows) com código de saída,
  `stdout` e `stderr` retornando ao celular e aparecendo em toast + logs de rede.
- **Clipboard:** escrita no clipboard real (`electron.clipboard`, `wl-copy`) com auto-sync a cada 1,5 s.
- **Arquivos e links:** transferência em stream (32 KiB + SHA-256) para `Downloads/Pad2PS Connect` e abertura de
  URLs no navegador padrão (`shell.openExternal` / `Intent.ACTION_VIEW`).
- **Mídia:** MPRIS via `playerctl` (play/pause/next/prev/seek/volume/mute) e `AudioManager.dispatchMediaKeyEvent` no Android.
- **Notificações e chamadas:** notificação nativa no PC com o texto do Android e pausa automática da mídia ao tocar chamada.
- **SMS:** envio real pelo `SmsManager` no Android (permissão `SEND_SMS`, com erro explícito quando negada).
- **Ficha técnica:** dados reais de bateria, CPU, RAM, GPU, disco e IP dos dois lados.
- **Entrada remota:** `ydotool`/`wtype` no Wayland, `xdotool` no X11 e SendKeys no Windows.
- **Automações:** regras avaliadas no processo principal (chamada recebida, bateria < 15%, sessão conectada, arquivo recebido).
- **Gerenciamento de módulos:** estado persistido no backend e gate real — pacote de módulo desativado é recusado
  com `module_disabled` nos dois sentidos.

## Correções de barramento

- TCP passa a usar a mesma porta **1716** do UDP de descoberta também no Android (antes 1717).
- `input`, `shortcut`, `media`, `command`, `sms` e `slide` eram registrados como "disponível apenas no Desktop"
  e descartados no Android; agora são roteados para o motor nativo com ACK.
- Ações não suportadas numa plataforma respondem erro explícito (`commands_not_supported_on_android`,
  `sms_requires_phone`, `input_not_supported_on_android`) em vez de silêncio.

## Testes

`node scripts/test-lan-modules.mjs` sobe dois serviços reais, pareia por SAS e valida os 11 módulos (24 verificações).

---

# Pad2PS Connect 1.0.3 (English)

All 11 modules now act on the remote device instead of only changing the UI: every packet carries `id` and
`module`, the peer executes the real effect and answers with an **ACK** (`ok`, `result`, `error`).

Highlights: audible PC alarm, real shell execution with stdout/stderr, real clipboard sync, streamed file
transfers to Downloads, MPRIS playback control, Android notifications mirrored as native desktop notifications
with media pause on incoming calls, real SMS sending with permission status, real hardware specs, remote input
(ydotool/wtype/xdotool/SendKeys), context automations executed natively and a hard module gate that refuses
packets of disabled modules with `module_disabled`.

Android now uses TCP **1716** as well, and previously dropped action frames are routed to the native engine with
ACKs instead of being logged as "desktop only".
