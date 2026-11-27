# Lojas, distribuição e pendências do Pad2PS-Connect

**Escopo:** repositório `RbtSwift/Pad2PS-Connect`, versão `1.0.2`. A presença de arquivos aqui comprova
preparação local, não listagem ou aprovação em lojas externas.

## Estado resumido dos canais

- **GitHub Releases (canal real):** publicado manualmente com `gh release create`, 8 assets por versão
  (`.AppImage`, `.deb`, `.rpm`, `.flatpak`, `Setup.exe`, `Portable.exe`, `Android.apk`, `Android.aab`).
  Não existe workflow de CI neste repositório — todos os builds são locais.
- **Discord:** anúncio manual via webhook próprio (`finalizados/notify-discord.sh`, fora do repositório).
  Não há workflow `discord-changelog.yml` como no Pad2PS-Launcher.
- **Flatpak:** bundle gerado por `scripts/build-flatpak.sh` (build local, ramo `stable`) e instalado por
  usuário. Não há manifesto fonte com `generated-sources.json` nem submissão ao Flathub preparada.
- **Google Play / Fastlane:** não há `fastlane/`, `store-assets/` nem ficha de loja neste repositório.
  Distribuição Android é só por APK/AAB anexado à release.
- **Snap Store / AUR / APT:** não configurados (sem `snap/`, `PKGBUILD` ou página `gh-pages`).

## Segredos e variáveis esperados

- **Assinatura Android (opcional, local):** `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`,
  `ANDROID_KEY_PASSWORD` e o arquivo `android/android/app/pad2ps-connect-release.keystore`
  (ignorado pelo `.gitignore`). Sem eles, o APK/AAB sai assinado em debug.
- **Discord:** webhook fica em arquivo local fora do repositório (`finalizados/.discord-webhook`,
  permissão `600`). Nunca commitar.

## Pendências conhecidas

1. **Flatpak com runtime EOL:** `org.freedesktop.Platform` 24.08 não recebe mais correções; o build emite
   aviso. Atualizar `runtime-version`/`base-version` no `desktop/com.rbtswift.pad2psconnect.yml` exige
   validar o BaseApp do Electron correspondente.
2. **Selo de release:** os artefatos Android atuais são assinados em debug (não há keystore no ambiente de
   build); para Play Store é preciso keystore de release.
3. **SMS/Notificações:** o espelhamento é real (NotificationListener + receivers), mas a Central de SMS do
   app ainda trabalha com dados locais — não lê nem envia SMS nativos.
4. **Downloads remotos (SFTP):** no Android o download remoto é recusado; no Desktop é limitado à pasta
   pessoal do usuário.
5. **Comandos remotos:** desativados por padrão (`allowRemoteCommands` em `lan-identity.json`).
6. **Verificação em hardware real:** pareamento, notificações, chamadas, SMS, SSID e o scanner CameraX
   precisam de teste em aparelhos reais; o build apenas garante compilação e registro no manifesto.
7. **Sem CI:** releases, checksums e anúncios são manuais; qualquer automação exigiria criar
   `.github/workflows` do zero.

## Checklist prático antes da próxima release

1. Sincronizar versão em `package.json`, `desktop/package.json`, `build.gradle` (`versionName`/`versionCode`)
   e `desktop/com.rbtswift.pad2psconnect.metainfo.xml`.
2. Atualizar `RELEASE_NOTES.md` em **PT-BR e inglês**.
3. `npm run lint` + `npm run build` + `npm run android:sync`.
4. Gerar os 6 instaladores Desktop e os 2 pacotes Android (`MANUAL_EMPACOTAMENTO.md`).
5. Testar no PC instalado (Flatpak) e em pelo menos um Android real.
6. Publicar a release com os 8 assets e anunciar no Discord (PT-BR + inglês).
