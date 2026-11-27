## Português (Brasil) — v1.0.2

### Pareamento
- O código de 6 dígitos **não é mais gerado nem exibido antes da conexão**: o Dispositivo A precisa abrir TCP
  real na porta `1716` com o IP do Dispositivo B e receber `pair_request_ack`. Se a conexão falhar, o app
  mostra um erro claro de rede/firewall em vez de um código inútil.
- O Dispositivo B abre o **modal de solicitação em primeiro plano** ao receber `pair_request`, junto de uma
  **notificação do sistema** — "Dispositivo *X* deseja parear — Código: 123 456" — com botões **Aceitar** e
  **Recusar**. O código é o mesmo nos dois aparelhos, derivado do handshake daquela sessão única.
- Se já existir uma solicitação pendente do mesmo aparelho, tocar em "Parear" reabre essa solicitação em vez
  de iniciar uma segunda sessão.
- Removidos o PIN de sessão e o campo `sessionPin` dos anúncios UDP, do `hello` e do QR Code.

### QR Code
- O QR agora carrega o **IP real da interface Wi-Fi** (nunca `127.0.0.1` nem bridges virtuais como `docker0`),
  a porta TCP ativa, `deviceId`, `deviceName` e um `pairToken` de sessão: escanear conclui o pareamento
  automaticamente.
- **Leitor nativo no Android** (CameraX + ZXing) com permissão `CAMERA` em tempo de execução; o leitor por
  `getUserMedia` + jsQR continua como fallback no Desktop.

### Android
- Permissões e serviços dos 11 módulos revisados: rede/Wi-Fi/multicast/`NEARBY_WIFI_DEVICES`
  (`neverForLocation`), notificações, telefone/chamadas, SMS/contatos, mídia por versão,
  `MANAGE_EXTERNAL_STORAGE` e localização.
- Relatórios **`.txt` e `.pdf`** agora são gravados de verdade em `Downloads/Pad2PS-Connect` via
  `MediaStore.Downloads` (PDF 1.4 gerado no app, sem diálogo de impressão). Arquivos recebidos continuam
  indo para a mesma pasta.
- Novos componentes: `QrScannerActivity`, `QrScanBridge` e `PairingActionReceiver`.

### Desktop
- Notificação nativa de pareamento no Linux com o código e a janela trazida para o primeiro plano.
- Relatórios `.txt`/`.pdf` gravados em `Downloads/Pad2PS Connect`.
- Porta TCP padrão passou de `1717` para `1716` (mesma porta do UDP de descoberta).

---

## English — v1.0.2

### Pairing
- The 6-digit code is **no longer generated or shown before a real connection**: Device A must open a TCP
  connection on port `1716` to Device B's IP and receive `pair_request_ack`. Failed connections now surface a
  clear network/firewall error instead of a useless code.
- Device B opens the **foreground pairing request modal** on `pair_request` and posts a **system
  notification** — "Device *X* wants to pair — Code: 123 456" — with **Accept** and **Reject** actions. Both
  devices show the same code derived from that single session's handshake.
- If a request from the same device is already pending, tapping "Pair" reopens it instead of starting a second
  session.
- Removed the session PIN and `sessionPin` field from UDP announces, `hello` and the QR Code.

### QR Code
- The QR Code now carries the **real Wi-Fi interface IP** (never `127.0.0.1` or virtual bridges such as
  `docker0`), the active TCP port, `deviceId`, `deviceName` and a session `pairToken`, so scanning finishes
  pairing automatically.
- **Native Android scanner** (CameraX + ZXing) requesting `CAMERA` at runtime; the `getUserMedia` + jsQR
  scanner remains as the desktop fallback.

### Android
- Permissions and services for all 11 modules reviewed: network/Wi-Fi/multicast/`NEARBY_WIFI_DEVICES`
  (`neverForLocation`), notifications, phone/calls, SMS/contacts, version-aware media permissions,
  `MANAGE_EXTERNAL_STORAGE` and location.
- **`.txt` and `.pdf` reports** are now really written to `Downloads/Pad2PS-Connect` through
  `MediaStore.Downloads` (PDF 1.4 generated in-app, no print dialog). Received files land in the same folder.
- New components: `QrScannerActivity`, `QrScanBridge` and `PairingActionReceiver`.

### Desktop
- Native Linux pairing notification including the code, with the window brought to the foreground.
- `.txt`/`.pdf` reports written to `Downloads/Pad2PS Connect`.
- Default TCP port moved from `1717` to `1716` (same port as UDP discovery).

---

### Downloads / Assets

| Arquivo | Plataforma |
|---|---|
| `Pad2PS-Connect-1.0.2-x86_64.AppImage` | Linux (portátil) |
| `Pad2PS-Connect-1.0.2-amd64.deb` | Debian/Ubuntu |
| `Pad2PS-Connect-1.0.2-x86_64.rpm` | Fedora/openSUSE |
| `Pad2PS-Connect-1.0.2-x86_64.flatpak` | Flatpak (usuário) |
| `Pad2PS-Connect-1.0.2-Setup.exe` | Windows (instalador) |
| `Pad2PS-Connect-1.0.2-Portable.exe` | Windows (portátil) |
| `Pad2PS-Connect-1.0.2-Android.apk` | Android (instalação direta) |
| `Pad2PS-Connect-1.0.2-Android.aab` | Android App Bundle |
