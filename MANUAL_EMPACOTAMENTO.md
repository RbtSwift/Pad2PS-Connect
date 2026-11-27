# Manual técnico de empacotamento — Pad2PS Connect

Procedimento usado para gerar a família completa de pacotes (Desktop Linux/Windows e Android) na versão
`1.0.2`. Todos os comandos são executados na raiz do repositório.

## 1. Preparação do ambiente

O projeto usa uma toolchain local em `.tools/` (ignorada pelo Git):

```bash
export PATH="$PWD/.tools/node/bin:$PWD/.tools/jdk17/bin:$PATH"
export ANDROID_HOME="$PWD/.tools/android-sdk"
export JAVA_HOME="$PWD/.tools/jdk17"
node -v    # v22.x
java -version  # 17
```

Dependências:

```bash
npm install
npm run desktop:install   # cd desktop && npm install
npm run android:install   # cd android && npm install
```

Ferramentas de sistema usadas pelos pacotes Linux: `rpmbuild`, `ar`, `flatpak-builder`, `wine`
(para os `.exe`), além dos runtimes Flatpak `org.freedesktop.Platform//24.08` e
`org.electronjs.Electron2.BaseApp//24.08`.

## 2. Verificações obrigatórias

```bash
npm run lint    # tsc --noEmit
npm run build   # vite build -> dist/
```

`npm run lint` falha se `tsconfig.json` deixar de excluir `desktop/flatpak_build`, `desktop/flatpak_repo` e
`desktop/release` (arquivos gerados não são TypeScript).

## 3. Desktop Linux

```bash
npm run desktop:pack:linux
```

O script `desktop:pack:linux` executa, em sequência:

1. `npm run prepare-web` — copia `dist/` para `desktop/dist/`.
2. `npx electron-builder --linux AppImage dir` — gera `desktop/release/linux-unpacked/` e o `.AppImage`.
3. `scripts/build-linux-packages.sh` — monta `.deb` (`ar`) e `.rpm` (`rpmbuild`) a partir de
   `linux-unpacked`, instalando em `/opt/pad2ps-connect` com `.desktop`, ícone e metainfo.
4. `linux-unpacked/` vira dependência do Flatpak.

Saídas em `desktop/release/`:

- `Pad2PS-Connect-<versão>-x86_64.AppImage`
- `Pad2PS-Connect-<versão>-amd64.deb`
- `Pad2PS-Connect-<versão>-x86_64.rpm`

## 4. Desktop Windows

```bash
npm run desktop:pack:win
```

Gera `Setup.exe` (NSIS, instalação assistida) e `Portable.exe` em `desktop/release/`. No Linux depende de
`wine`; sem ele o electron-builder aborta.

## 5. Flatpak

```bash
npm run desktop:flatpak
```

`scripts/build-flatpak.sh` roda o build web, empacota com Electron, e então:

```bash
flatpak-builder --force-clean --user --default-branch=stable \
  --install-deps-from=flathub --repo=flatpak_repo flatpak_build com.rbtswift.pad2psconnect.yml
flatpak build-bundle flatpak_repo release/Pad2PS-Connect-<versão>-x86_64.flatpak \
  com.rbtswift.pad2psconnect stable
```

Cuidados:

- O ramo (`stable`) é o argumento **posicional** do `build-bundle`; `--branch` não existe.
- A versão mostrada por `flatpak info` vem do `<release version=...>` em
  `desktop/com.rbtswift.pad2psconnect.metainfo.xml` — atualize-o antes de recompilar.
- Instalação local de teste:

```bash
flatpak install --user -y --reinstall desktop/release/Pad2PS-Connect-<versão>-x86_64.flatpak
flatpak info com.rbtswift.pad2psconnect | grep Versão
flatpak run com.rbtswift.pad2psconnect
```

## 6. Android

```bash
npm run android:sync   # build web + npx cap sync android
npm run android:apk    # gradlew assembleRelease
npm run android:aab    # gradlew bundleRelease
```

Saídas do Gradle:

- `android/android/app/build/outputs/apk/release/app-release.apk`
- `android/android/app/build/outputs/bundle/release/app-release.aab`

Copie para `android/artifacts/` com o padrão do repositório:

```bash
cp android/android/app/build/outputs/apk/release/app-release.apk \
   android/artifacts/Pad2PS-Connect-<versão>-Android.apk
cp android/android/app/build/outputs/bundle/release/app-release.aab \
   android/artifacts/Pad2PS-Connect-<versão>-Android.aab
```

Assinatura: `build.gradle` usa o keystore `pad2ps-connect-release.keystore` **somente** se o arquivo existir
e as três variáveis de senha/alias estiverem definidas; caso contrário assina em debug. Verifique o
manifesto mesclado quando adicionar componentes:

```bash
.tools/android-sdk/build-tools/34.0.0/aapt2 dump xmltree --file AndroidManifest.xml \
  android/artifacts/Pad2PS-Connect-<versão>-Android.apk | grep -E "Activity|Receiver|uses-permission"
```

## 7. Assinatura Android (keystore do ecossistema)

A keystore é a mesma de Pad2PS e Pad2PS-Launcher e **não** é versionada (`*.keystore` no `.gitignore`):

| Item | Valor |
|---|---|
| Arquivo | `android/android/app/signing.keystore` |
| SHA-256 do arquivo | `7bbe9d1b066b6ab7aac2e3dafe761aec422ce3107b347e7ab0c2cf47f7074bee` |
| Tipo / alias | PKCS12 / `my-key-alias` |
| Certificado | `CN=Pad2PS Admin, OU=Engineering, O=Pad2PS — Guia Visual de Controle, C=US` |
| SHA-1 | `99:76:03:D5:A8:5A:73:C1:8B:7D:29:96:BB:69:6D:D9:A4:FD:D1:B5` |
| SHA-256 | `2B:11:FD:4F:8F:56:CC:38:29:49:01:7D:31:5A:54:6F:90:3E:BF:58:D6:50:D9:CE:0D:C0:E8:8E:37:01:AE:37` |

Credenciais ficam **fora do Git**. A forma mais simples é preencher `Pad2PS-Connect/signing.properties`
(chmod 600, ignorado) com as três chaves; o `build.gradle` lê esse arquivo automaticamente:

```properties
ANDROID_KEYSTORE_PASSWORD=...
ANDROID_KEY_ALIAS=my-key-alias
ANDROID_KEY_PASSWORD=...
```

Alternativa (CI ou sessão temporária), com precedência sobre o arquivo:

```bash
export ANDROID_KEYSTORE_PASSWORD='...'
export ANDROID_KEY_ALIAS='my-key-alias'
export ANDROID_KEY_PASSWORD='...'
```

Conferir os fingerprints da keystore:

```bash
keytool -list -v -keystore android/android/app/signing.keystore \
  -storepass:env ANDROID_KEYSTORE_PASSWORD | grep -E 'Alias name|SHA1:|SHA256:'
# alternativa com o projeto configurado:
cd android/android && ./gradlew signingReport
```

Conferir a assinatura dos artefatos gerados (precisa bater com a tabela acima; se aparecer
`CN=Android Debug`, o build rodou sem as variáveis e o pacote não serve para publicação):

```bash
apksigner verify --print-certs android/artifacts/Pad2PS-Connect-<versão>-Android.apk
```

Digital Asset Links para `https://pad2ps.com.br`: o arquivo `android/assetlinks.json` já contém o
`package_name` e o SHA-256 acima e deve ser servido em `/well-known/assetlinks.json` com
`Content-Type: application/json` em `/.well-known/assetlinks.json`. Ao adotar Play App Signing, acrescente o SHA-256 da chave do Play Console.

## 8. Publicação da release

```bash
gh release create v<versão> \
  desktop/release/Pad2PS-Connect-<versão>-x86_64.AppImage \
  desktop/release/Pad2PS-Connect-<versão>-amd64.deb \
  desktop/release/Pad2PS-Connect-<versão>-x86_64.rpm \
  desktop/release/Pad2PS-Connect-<versão>-x86_64.flatpak \
  desktop/release/Pad2PS-Connect-<versão>-Setup.exe \
  desktop/release/Pad2PS-Connect-<versão>-Portable.exe \
  android/artifacts/Pad2PS-Connect-<versão>-Android.apk \
  android/artifacts/Pad2PS-Connect-<versão>-Android.aab \
  --title "Pad2PS Connect <versão>" --notes-file RELEASE_NOTES.md
```

Depois: anúncio no Discord (`finalizados/notify-discord.sh Pad2PS-Connect v<versão>`) e atualização do app
instalado no PC (`flatpak install --reinstall` do bundle novo).

## 9. Checklist de nova versão

1. Versão em `package.json`, `desktop/package.json`, `build.gradle` (`versionName` + `versionCode`).
2. Entrada `<release>` no metainfo AppStream.
3. `RELEASE_NOTES.md` em PT-BR e inglês.
4. `npm run lint` e `npm run build`.
5. Seis instaladores Desktop + APK/AAB.
6. `git commit` + `git push origin main`.
7. Release com 8 assets, anúncio no Discord, Flatpak reinstalado no PC.

## 10. Limites que não devem ser presumidos

- Não há CI: nada é gerado automaticamente a partir de uma tag.
- O APK/AAB atual não é assinado para loja (sem keystore no ambiente).
- `flatpak-builder` avisa que o runtime `org.freedesktop.Platform` 24.08 está em fim de vida.
- Testes em hardware real (pareamento, câmera, notificações, SMS, chamadas) não são cobertos pelo build.
