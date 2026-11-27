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
5. **Assinatura Android condicional:** `android/android/app/build.gradle` só assina em release se existir
   `pad2ps-connect-release.keystore` **e** `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`,
   `ANDROID_KEY_PASSWORD`; caso contrário o artefato sai com assinatura de debug.
6. **`tsc` varre o repositório:** `tsconfig.json` exclui `desktop/flatpak_build`, `desktop/flatpak_repo` e
   `desktop/release`, senão o lint quebra com arquivos gerados.
7. **`MainActivity` não pode chamar `super.onPermissionRequest`** (não existe): o vídeo da câmera é
   concedido manualmente em `grantCameraResources`; áudio e demais recursos são negados.
8. **`flatpak build-bundle` não aceita `--branch`**: o ramo (`stable`) é o argumento posicional final.
9. **Windows no Linux depende de wine** (`/usr/bin/wine`) para gerar `Setup.exe`/`Portable.exe`.
10. **Metainfo AppStream define a versão exibida pelo Flatpak:** adicione `<release version=...>` em
    `desktop/com.rbtswift.pad2psconnect.metainfo.xml`, senão `flatpak info` mostra a versão antiga mesmo
    com o app novo instalado.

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
