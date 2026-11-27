# 🔗 Pad2PS Connect (`v1.0.2`)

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
