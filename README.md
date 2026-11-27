# Pad2PS Connect

Integração em rede local (Wi-Fi/LAN) entre **PC (Linux/Windows)** e **Android**, 100% offline e sem custo:
descoberta automática de dispositivos, pareamento por PIN/QR com criptografia, transferência real de
arquivos e links, clipboard sincronizado, ping de latência, alarme de localização e ficha técnica real
do dispositivo.

- App ID: `com.rbtswift.pad2psconnect`
- App web: React 19 + Vite + Tailwind 4 (mesma stack do Pad2PS)
- Desktop: Electron 45 + electron-builder 26 (AppImage, `.deb`, `.rpm`, Flatpak, `.exe`)
- Android: Capacitor 6 + plugin nativo Java (APK/AAB)

## Arquitetura

```
src/                      interface React; connectService fala com o bridge nativo
desktop/                  shell Electron + camada de rede em Node (desktop/lan)
android/                  projeto Capacitor; android/android contém o plugin Java
```

| Arquivo | Papel |
|---|---|
| `src/services/connectService.ts` | única porta de entrada da UI; persiste preferências e traduz eventos nativos |
| `src/services/lanProtocol.ts` | contrato da API do bridge e constantes do protocolo |
| `desktop/electron-main.cjs` | janela, IPC, clipboard do sistema, abertura de links, downloads |
| `desktop/lan/discovery.cjs` | anúncio/escuta UDP 1716 (broadcast + multicast 239.255.42.99) |
| `desktop/lan/session.cjs` | handshake, quadros cifrados, arquivos por stream, ping |
| `desktop/lan/crypto.cjs` | ECDH P-256, HKDF-SHA256, AES-256-GCM, HMAC do transcript |
| `desktop/lan/service.cjs` | orquestração (pareamento, sessões, specs, ações remotas) |
| `desktop/lan/specs.cjs` | leitura real de SO, CPU, RAM, GPU, disco, placa e bateria |
| `android/.../LanEngine.java` | equivalente Android: UDP, TCP, clipboard, alarme, MediaStore |
| `android/.../LanSession.java` | sessão Java espelhando o protocolo |
| `android/.../LanCrypto.java` | ECDH/HKDF/AES-GCM/HMAC compatíveis byte a byte com o Node |
| `android/.../Pad2PSConnectPlugin.java` | plugin Capacitor `Pad2PSConnect` |

## Protocolo v1

- **Descoberta:** UDP `1716`. Cada app anuncia a cada 4 s (identidade, tipo, sistema, porta TCP, PIN da
  sessão, impressão digital) para broadcast e multicast; entradas expiram em 12 s.
- **Transporte:** TCP (porta `1717`, com fallback dinâmico). Cada mensagem de controle é uma linha JSON.
- **Handshake:** ECDH P-256 efêmero por conexão → HKDF-SHA256 → AES-256-GCM. Dispositivo já pareado
  prova posse da chave com HMAC-SHA256 sobre o transcript (autenticação mútua). O primeiro pareamento
  usa o PIN de 6 dígitos exibido no outro aparelho; a chave de pareamento (32 bytes) é então trocada
  dentro do canal cifrado e salva localmente.
- **Mensagens:** `ping/pong`, `clipboard`, `url`, `alarm`, `alarm:stop`, `input`, `shortcut`, `media`,
  `command`, `sms`, `slide`, `specs:request/specs`, `filedownload`, `file:offer/accept/reject/chunk/end`.
- **Arquivos:** blocos base64 de 32 KB com progresso real e verificação SHA-256 no destino. No PC vão
  para `~/Downloads/Pad2PS Connect`; no Android para `Download/Pad2PS Connect` (MediaStore) ou pasta
  privada quando não há permissão de armazenamento.

Nenhum dado sai da rede local: não existe servidor, conta ou telemetria.

## Desenvolvimento

```bash
npm install
npm run build          # build web (dist/)
npm run lint           # tsc --noEmit
npm run dev            # interface web (sem bridge nativo: rede desabilitada)
```

### Desktop

```bash
npm run desktop:install
npm run desktop:dev            # compila a web e abre o Electron
npm run desktop:pack:linux     # AppImage + .deb + .rpm em desktop/release
npm run desktop:pack:win       # .exe (NSIS) + portable (requer Windows ou Wine)
npm run desktop:flatpak        # bundle Flatpak (requer flatpak-builder)
```

### Android

```bash
npm run android:install
npm run android:sync           # copia dist/ para o projeto Capacitor
npm run android:apk            # APK de release em android/android/app/build/outputs/apk/release
npm run android:aab            # AAB em android/android/app/build/outputs/bundle/release
```

Para assinar de verdade, crie `android/android/app/pad2ps-connect-release.keystore` e exporte
`ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` e `ANDROID_KEY_PASSWORD`. Sem isso o build de release
usa a assinatura de debug (apenas testes).

## Dependências de sistema

| Necessidade | Pacote |
|---|---|
| Build web | Node.js 22+ |
| Empacotar Linux | `rpm` (rpmbuild) e utilitários do electron-builder; `dpkg` para `.deb` (opcional) |
| Flatpak | `flatpak`, `flatpak-builder` e runtime `org.electronjs.Electron2.BaseApp` 24.08 |
| Android | JDK 17, Android SDK (platform 34 + build-tools 34.0.0) |
| Windows | executar em Windows ou Wine com NSIS |

Recursos opcionais no Linux: `xdotool` (digitar texto/atalhos remotos), `playerctl` (MPRIS),
`wpctl`/`pactl` (volume), `lspci` (GPU).

## Segurança

- Sessões são cifradas ponta a ponta na LAN; nada é enviado para a internet.
- O pareamento exige confirmação nos dois lados e PIN válido; a chave de pareamento é aleatória e
  permanece na máquina.
- Execução de comandos remotos vem **desativada** (`settings.allowRemoteCommands` em
  `lan-identity.json`); downloads remotos no PC são restritos à pasta pessoal.
- O PIN de pareamento é anunciado na rede para viabilizar o fluxo de 6 dígitos; pareie apenas em redes
  confiáveis e remova dispositivos que não reconhece.
