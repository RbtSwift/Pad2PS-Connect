#!/usr/bin/env bash
# Gera o bundle Flatpak do Pad2PS Connect a partir do build Electron local.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if ! command -v flatpak-builder >/dev/null 2>&1; then
  echo "flatpak-builder não encontrado. Instale (Fedora: sudo dnf install flatpak-builder / Debian: sudo apt install flatpak-builder) e adicione o Flathub:" >&2
  echo "  flatpak remote-add --if-not-exists flathub https://flathub.org/repo/flathub.flatpakrepo" >&2
  echo "  flatpak install flathub org.electronjs.Electron2.BaseApp//24.08" >&2
  exit 1
fi

npm run build
(cd desktop && npm run prepare-web && npx electron-builder --linux dir --publish never)

VERSION="$(node -p "require('./package.json').version")"
BUNDLE="release/Pad2PS-Connect-${VERSION}-x86_64.flatpak"

cd desktop
flatpak-builder --force-clean --user --default-branch=stable \
  --install-deps-from=flathub \
  --repo=flatpak_repo flatpak_build com.rbtswift.pad2psconnect.yml

mkdir -p release
rm -f -- "$BUNDLE"
# O ramo é o argumento posicional final (não existe --branch no build-bundle).
flatpak build-bundle flatpak_repo "$BUNDLE" com.rbtswift.pad2psconnect stable
echo "Bundle Flatpak: $ROOT/desktop/$BUNDLE"
