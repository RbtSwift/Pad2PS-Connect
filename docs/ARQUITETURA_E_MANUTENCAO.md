# Arquitetura e manutenção do Pad2PS-Connect

Este guia descreve o código de `RbtSwift/Pad2PS-Connect` na versão `1.0.2` e serve como ponto de partida
para outra pessoa ou IA continuar o trabalho. Tudo aqui foi verificado nos arquivos deste repositório;
configuração de contas, segredos e lojas externas não pode ser inferida do código.

## Visão geral

Uma única interface React/TypeScript é compartilhada pelo Desktop e pelo Android. Não existem dois
frontends: o mesmo `src/` é compilado uma vez em `dist/` e consumido por dois empacotadores.

- `src/` → React + Vite → `dist/`
- `desktop/` → `dist/` copiado para `desktop/dist/` → Electron (Linux e Windows)
- `android/` → `dist/` copiado pelo `cap sync` para `android/android/app/src/main/assets/public` → Gradle

A interface nunca fala rede diretamente: `src/services/connectService.ts` detecta o bridge
(`window.pad2psConnect` no Electron, `Capacitor.Plugins.Pad2PSConnect` no Android), normaliza eventos e
expõe uma API única. Sem bridge (`npm run dev`), o app permanece funcional apenas com preferências locais e
registra a limitação nos Logs de Rede.

## Arquivos principais

- `package.json`: versão única da família (`1.0.2`), scripts de build/empacotamento.
- `src/App.tsx`: composição da UI e assinatura de eventos (`pairing:incoming`, `pairing:accepted`, arquivos,
  clipboard, notificações, chamadas).
- `src/services/connectService.ts`: ponte para o bridge, persistência (`localStorage`), logs de rede,
  `startPairing`, `getLocalEndpoint`, `saveReport`, `scanNativeQr`.
- `src/services/lanProtocol.ts`: contrato `LanBridge` e constantes do protocolo (`DISCOVERY_PORT` 1716).
- `src/services/reportExport.ts`: gerador de PDF 1.4 e conversão base64 (usado por `.txt`/`.pdf`).
- `src/components/PairingModal.tsx`: modal de pareamento, QR (JSON com `pairToken`) e abas.
- `src/components/QrCodeScanner.tsx`: scanner nativo quando o bridge oferece, `jsQR` como fallback.
- `desktop/electron-main.cjs`: janela, IPC (`lan:*`), clipboard do sistema, notificação de pareamento,
  `focusWindow`, `saveReport`.
- `desktop/electron-preload.cjs`: expõe `window.pad2psConnect` (contextIsolation ligado).
- `desktop/lan/protocol.cjs`: `DEFAULT_TCP_PORT` = 1716 e timeouts (`PAIR_TIMEOUT_MS` 120 s).
- `desktop/lan/crypto.cjs`: ECDH P-256, HKDF, AES-256-GCM, `pairingCode` (SAS) e `pairAcceptMac`.
- `desktop/lan/session.cjs`: handshake, `pair_request`/`pair_request_ack`, `pair:accept`, `pair:reply`,
  arquivos por stream e mensagens de controle.
- `desktop/lan/service.cjs`: servidor TCP, sessões, `pair`, `acceptPairing`, `localEndpoint`,
  `preferredLocalAddress` (IP real do Wi-Fi).
- `desktop/lan/discovery.cjs`: anúncio UDP 1716 (broadcast + multicast), sem PIN no payload.
- `desktop/lan/store.cjs`: identidade persistente em `<userData>/lan-identity.json` (nunca versionado).
- `android/android/app/src/main/java/com/rbtswift/pad2psconnect/`: `LanEngine`, `LanSession`, `LanCrypto`,
  `LanSpecs`, `Pad2PSConnectPlugin`, `MainActivity`, `QrScannerActivity`, `QrScanBridge`,
  `PairingActionReceiver`, `Pad2PSNotificationListener`, `Pad2PSSmsReceiver`.
- `scripts/build-linux-packages.sh`: gera `.deb` e `.rpm` com `ar`/`rpmbuild` (sem fpm).
- `scripts/build-flatpak.sh`: build do Electron + `flatpak-builder` + `build-bundle` no ramo `stable`.

## Fluxo de pareamento (invariantes)

1. O iniciador abre TCP em `ip:1716` e envia `hello` com `mode: "pair"`.
2. **Nenhum código existe antes disso.** Não há `randomPin`, `sessionPin` ou PIN anunciado no UDP.
3. O iniciador envia `pair_request` (com `pairToken` quando veio de QR).
4. O respondedor valida o token, responde **`pair_request_ack`** e só então deriva o SAS.
5. O iniciador deriva o SAS **ao receber o ack**; os dois exibem o mesmo código de 6 dígitos.
6. `pair:accept` (HMAC do transcript) é trocado; apenas o respondedor gera a `pairKey` e envia
   `pair:reply` depois das duas confirmações.
7. O destinatário abre modal em primeiro plano + notificação nativa (“Dispositivo X deseja parear —
   Código: 123 456”) com Aceitar/Recusar.
8. Se já existir solicitação pendente do mesmo dispositivo, `pair()` reaproveita a sessão em vez de abrir
   uma segunda.

## Invariantes e armadilhas técnicas já resolvidas

1. **UDP e TCP usam a mesma porta 1716**, em namespaces diferentes — não troque só um dos lados.
2. **Paridade byte a byte do protocolo:** qualquer mudança em `crypto.cjs` precisa ser replicada em
   `LanCrypto.java` (`pairingCode`, `pairAcceptMac`, `transcript`, ordens iniciador/respondedor).
3. **Nada de `sessionPin`:** o campo ainda existe em respostas por compatibilidade, mas sempre vazio.
4. **IP do QR:** `preferredLocalAddress()` prefere `wl*`/`wlan0` e descarta `docker`, `veth`, `virbr`,
   `tun`, `vmnet` e link-local — nunca usar `localAddresses()[0]` para o QR.
5. **Assinatura Android do ecossistema:** a keystore é `android/android/app/signing.keystore` — a mesma
   usada por Pad2PS e Pad2PS-Launcher (arquivo idêntico, SHA-256 `7bbe9d1b…74bee`) e ignorada pelo Git. O
   build só assina em release quando o arquivo existe **e** as três variáveis (`ANDROID_KEYSTORE_PASSWORD`,
   `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) estão definidas; senão cai para a chave de debug e os
   hashes documentados abaixo deixam de valer.
6. **`tsc` varre o repositório:** `tsconfig.json` exclui `desktop/flatpak_build`, `desktop/flatpak_repo` e
   `desktop/release`, senão o lint quebra com arquivos gerados.
7. **`MainActivity` não pode chamar `super.onPermissionRequest`** (não existe): o vídeo da câmera é
   concedido manualmente em `grantCameraResources`; áudio e demais recursos são negados.
8. **`flatpak build-bundle` não aceita `--branch`**: o ramo (`stable`) é o argumento posicional final.
9. **Windows no Linux depende de wine** (`/usr/bin/wine`) para gerar `Setup.exe`/`Portable.exe`.
10. **Metainfo AppStream define a versão exibida pelo Flatpak:** adicione `<release version=...>` em
    `desktop/com.rbtswift.pad2psconnect.metainfo.xml`, senão `flatpak info` mostra a versão antiga mesmo
    com o app novo instalado.

## Assinatura Android e Digital Asset Links

| Item | Valor |
|---|---|
| `applicationId` / `package_name` | `com.rbtswift.pad2psconnect` |
| Keystore (não versionada) | `android/android/app/signing.keystore` (PKCS12, alias `my-key-alias`) |
| SHA-256 do arquivo da keystore | `7bbe9d1b066b6ab7aac2e3dafe761aec422ce3107b347e7ab0c2cf47f7074bee` |
| DN do certificado | `CN=Pad2PS Admin, OU=Engineering, O=Pad2PS — Guia Visual de Controle, C=US` |
| **SHA-1** | `99:76:03:D5:A8:5A:73:C1:8B:7D:29:96:BB:69:6D:D9:A4:FD:D1:B5` |
| **SHA-256** | `2B:11:FD:4F:8F:56:CC:38:29:49:01:7D:31:5A:54:6F:90:3E:BF:58:D6:50:D9:CE:0D:C0:E8:8E:37:01:AE:37` |
| Digital Asset Links | `android/assetlinks.json` → `https://pad2ps.com.br/.well-known/assetlinks.json` |
| Credenciais locais | `Pad2PS-Connect/signing.properties` (chmod 600, ignorado pelo Git) |

O certificado é o mesmo dos APKs publicados de Pad2PS (`v1.0.6`) e Pad2PS-Launcher (`v1.0.19`), conferido
com `apksigner verify --print-certs`. Senha e alias **nunca** entram no repositório; ficam em
`signing.properties` na raiz do projeto (ignorado, permissão 600) ou em variáveis de ambiente:

```bash
export ANDROID_KEYSTORE_PASSWORD='...'
export ANDROID_KEY_ALIAS='...'
export ANDROID_KEY_PASSWORD='...'
cd android/android && ./gradlew assembleRelease bundleRelease
```

O `build.gradle` lê primeiro as variáveis de ambiente, depois `signing.properties` e por último `-P`.
As credenciais da keystore do ecossistema foram localizadas em
`Pad2PS-Launcher-Android/android/app/build.gradle` (fallback local antigo, que usa o mesmo arquivo de
keystore) e validadas com `keytool` contra `signing.keystore`.

Extrair os fingerprints:

```bash
keytool -list -v -keystore android/android/app/signing.keystore -storepass:env ANDROID_KEYSTORE_PASSWORD \
  | grep -E 'Alias name|SHA1:|SHA256:'
# ou, com a senha configurada:
cd android/android && ./gradlew signingReport
# conferir o artefato final:
apksigner verify --print-certs android/artifacts/Pad2PS-Connect-<versão>-Android.apk
```

O `assetlinks.json` precisa ser servido com `Content-Type: application/json` em
`https://pad2ps.com.br/.well-known/assetlinks.json` (sem redirecionamentos). Se o app passar a usar **Play
App Signing**, acrescente também o SHA-256 da chave do Play Console ao mesmo arquivo.

## Rotina de manutenção

1. Atualize a versão em `package.json`, `desktop/package.json` e `android/android/app/build.gradle`
   (`versionName` + `versionCode` incremental).
2. Adicione a entrada da versão em `desktop/com.rbtswift.pad2psconnect.metainfo.xml`.
3. Escreva `RELEASE_NOTES.md` **em PT-BR e inglês**.
4. Rode `npm run lint`, `npm run build`, `npm run android:sync`, e os empacotamentos por plataforma
   (`MANUAL_EMPACOTAMENTO.md`).
5. Copie o APK/AAB para `android/artifacts/`, publique a release com os 8 assets e anuncie no Discord.
6. Teste em aparelho real: pareamento (mesmo código nos dois), recusa, QR, notificações e gravação em
   `Downloads/Pad2PS-Connect`.

## Barramento de módulos e formato dos pacotes (1.0.3)

Toda mensagem de controle é **uma linha JSON** cifrada com AES-256-GCM (`{enc:1, iv, tag, data}`)
sobre a sessão TCP autenticada por ECDH + código SAS. A partir da 1.0.3 nenhuma ação fica só na UI:
cada quadro leva `id` e `module`, o par remoto executa o efeito real e responde com um ACK.

| Campo | Descrição |
|---|---|
| `t` | tipo do quadro (`command`, `media`, `clipboard`, `file:offer`, ...) |
| `id` | identificador curto da ação, devolvido no ACK |
| `module` | módulo responsável (`commands`, `media`, `files`, `clipboard`, ...) |

Resposta padrão (sempre enviada, inclusive em caso de recusa):

```json
{"t":"ack","id":"a-1732...-9f2c","module":"commands","action":"command",
 "ok":true,"result":{"code":0,"stdout":"pad2ps-ok","stderr":""},"error":""}
```

Envio de arquivos continua em `file:offer` → `file:accept` → `file:chunk` (base64, 32 KiB) →
`file:end` (SHA-256), com gravação em `Downloads/Pad2PS Connect`.

### Quadros por módulo

| Módulo | Quadros | Efeito real / resultado no ACK |
|---|---|---|
| `findDevice` | `ping` / `pong`, `alarm`, `alarm:stop` | Latência medida na sessão; alarme audível gerado em WAV e tocado por `paplay`/`pw-play`/`aplay` no PC e `AlarmPlayer` no Android |
| `commands` | `command` | Shell real (`/bin/sh -lc` no Linux, `cmd /c` no Windows) com `result: {code, stdout, stderr}` |
| `clipboard` | `clipboard` | Escrita no clipboard real (`electron.clipboard`, `wl-copy`) e no `ClipboardManager`; auto-sync a cada 1,5 s |
| `files` | `file:*`, `url`, `filedownload` | Stream direto do disco, gravação em Downloads e `shell.openExternal` / `Intent.ACTION_VIEW` |
| `media` | `media`, `media:state` | `playerctl`/MPRIS no PC (`play/pause/next/prev/seek/volume/mute`) e `AudioManager.dispatchMediaKeyEvent` no Android |
| `notifications` | `notification`, `call` | `NotificationListenerService` → notificação nativa no PC; ao tocar chamada a mídia é pausada |
| `sms` | `sms` | `SmsManager` no Android (permissão `SEND_SMS`); no PC o ACK devolve `sms_requires_phone` |
| `specs` | `specs:request`, `specs` | `upower`/`/sys/class/power_supply`, CPU/RAM/GPU/disco/IP no PC; `BatteryManager` + specs no Android |
| `input` | `input`, `shortcut`, `slide` | `ydotool`/`wtype` (Wayland), `xdotool` (X11) e SendKeys (Windows); no Android o ACK devolve `input_not_supported_on_android` |
| `automations` | (local) | Regras avaliadas no backend com ação real (`pause_media`, `desktop_alert`, `sync_clipboard`, `mute_volume`, `open_launcher`) |
| `moduleManager` | `module:state` | Estado ativo/inativo propagado e aplicado dos dois lados |

### Gate de módulos

`module:state` (`{"commands": true, "media": false, ...}`) é enviado no `ready` e a cada alteração.
Pacote de módulo desativado recebe `{"ok":false,"error":"module_disabled"}` e **nada** é executado;
no envio a UI já falha com o mesmo código. A origem é `settings.modules` em `lan-identity.json`
(Desktop) e `SharedPreferences.modules` (Android).

### Automações

Gatilhos: `wifi_connected` (sessão estabelecida), `call_received`, `battery_below_15`, `file_received`.
Ações: `pause_media`, `desktop_alert`, `sync_clipboard`, `mute_volume`, `open_launcher`. As regras ficam em
`lan-identity.json -> automations` e são avaliadas no processo principal, não na interface.

### Teste do barramento

```bash
node scripts/test-lan-modules.mjs   # dois LanService reais em TCP 1716, 24 verificações
```
