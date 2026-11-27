#!/usr/bin/env bash
# Empacota .deb e .rpm a partir de desktop/release/linux-unpacked.
# Usa ar/rpmbuild porque o fpm embutido no electron-builder exige libcrypt.so.1
# (libxcrypt-compat), que não existe por padrão em distribuições Fedora.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DESKTOP="$ROOT/desktop"
UNPACKED="$DESKTOP/release/linux-unpacked"
BUILD="$ROOT/scripts/.build"
VERSION="$(sed -n 's/^[[:space:]]*"version": "\([^"]*\)".*/\1/p' "$DESKTOP/package.json" | head -1)"
TARGETS="${1:-deb rpm}"
APP_ID="com.rbtswift.pad2psconnect"
INSTALL_DIR="/opt/pad2ps-connect"
SUMMARY="Integração em rede local entre PC e Android"
DESCRIPTION="Pad2PS Connect descobre dispositivos na rede local via UDP, pareia por PIN/QR com criptografia ECDH + AES-GCM e transfere arquivos, links, clipboard e comandos entre PC (Linux/Windows) e Android — 100% offline."

if [ ! -x "$UNPACKED/pad2ps-connect" ]; then
  echo "Build ausente: rode 'npx electron-builder --linux AppImage dir' antes." >&2
  exit 1
fi

mkdir -p "$DESKTOP/release" "$BUILD"

stage_common() {
  local stage="$1"
  mkdir -p "$stage$INSTALL_DIR" "$stage/usr/bin" "$stage/usr/share/applications" \
    "$stage/usr/share/icons/hicolor/512x512/apps" "$stage/usr/share/metainfo"
  cp -a "$UNPACKED/." "$stage$INSTALL_DIR/"
  chmod 4755 "$stage$INSTALL_DIR/chrome-sandbox" || true
  ln -sf "$INSTALL_DIR/pad2ps-connect" "$stage/usr/bin/pad2ps-connect"
  install -Dm644 "$DESKTOP/com.rbtswift.pad2psconnect.desktop" \
    "$stage/usr/share/applications/$APP_ID.desktop"
  install -Dm644 "$DESKTOP/build/icon-512.png" \
    "$stage/usr/share/icons/hicolor/512x512/apps/$APP_ID.png"
  install -Dm644 "$DESKTOP/com.rbtswift.pad2psconnect.metainfo.xml" \
    "$stage/usr/share/metainfo/$APP_ID.metainfo.xml"
}

build_deb() {
  local stage="$BUILD/deb"
  echo "== .deb =="
  rm -rf "$stage"
  stage_common "$stage"
  mkdir -p "$stage/DEBIAN"
  local size
  size="$(du -sk "$stage$INSTALL_DIR" | cut -f1)"
  cat > "$stage/DEBIAN/control" <<CONTROL
Package: pad2ps-connect
Version: $VERSION
Section: net
Priority: optional
Architecture: amd64
Installed-Size: $size
Maintainer: Pad2PS (Ravi Rosa) <pad2ps@eusolravi.com.br>
Homepage: https://github.com/RbtSwift/Pad2PS-Connect
Depends: libgtk-3-0, libnotify4, libnss3, libxss1, libxtst6, xdg-utils, libatspi2.0-0, libsecret-1-0
Recommends: xdotool, playerctl
Description: $SUMMARY
 $DESCRIPTION
CONTROL

  (cd "$stage" && find . -path ./DEBIAN -prune -o -type f -print0 | xargs -0 md5sum > DEBIAN/md5sums)
  tar --owner=0 --group=0 -czf "$BUILD/control.tar.gz" -C "$stage/DEBIAN" .
  tar --owner=0 --group=0 -czf "$BUILD/data.tar.gz" -C "$stage" --exclude=./DEBIAN .
  printf '2.0\n' > "$BUILD/debian-binary"
  rm -f "$DESKTOP/release/Pad2PS-Connect-$VERSION-amd64.deb"
  (cd "$BUILD" && ar rc "$DESKTOP/release/Pad2PS-Connect-$VERSION-amd64.deb" \
    debian-binary control.tar.gz data.tar.gz)
  echo "gerado: $DESKTOP/release/Pad2PS-Connect-$VERSION-amd64.deb"
}

build_rpm() {
  local topdir="$BUILD/rpm"
  echo "== .rpm =="
  rm -rf "$topdir"
  mkdir -p "$topdir"/{BUILD,RPMS,SOURCES,SPECS,SRPMS}
  cat > "$topdir/SPECS/pad2ps-connect.spec" <<SPEC
Name: pad2ps-connect
Version: $VERSION
Release: 1
Summary: $SUMMARY
License: MIT
URL: https://github.com/RbtSwift/Pad2PS-Connect
BuildArch: x86_64
AutoReqProv: no

%description
$DESCRIPTION

%install
rm -rf %{buildroot}
mkdir -p %{buildroot}$INSTALL_DIR %{buildroot}/usr/bin
mkdir -p %{buildroot}/usr/share/applications %{buildroot}/usr/share/icons/hicolor/512x512/apps
mkdir -p %{buildroot}/usr/share/metainfo
cp -a "$UNPACKED/." %{buildroot}$INSTALL_DIR/
chmod 4755 %{buildroot}$INSTALL_DIR/chrome-sandbox || true
ln -sf $INSTALL_DIR/pad2ps-connect %{buildroot}/usr/bin/pad2ps-connect
install -Dm644 "$DESKTOP/com.rbtswift.pad2psconnect.desktop" %{buildroot}/usr/share/applications/$APP_ID.desktop
install -Dm644 "$DESKTOP/build/icon-512.png" %{buildroot}/usr/share/icons/hicolor/512x512/apps/$APP_ID.png
install -Dm644 "$DESKTOP/com.rbtswift.pad2psconnect.metainfo.xml" %{buildroot}/usr/share/metainfo/$APP_ID.metainfo.xml

%files
$INSTALL_DIR
/usr/bin/pad2ps-connect
/usr/share/applications/$APP_ID.desktop
/usr/share/icons/hicolor/512x512/apps/$APP_ID.png
/usr/share/metainfo/$APP_ID.metainfo.xml

%changelog
* Thu Nov 26 2026 Pad2PS (Ravi Rosa) <pad2ps@eusolravi.com.br> - $VERSION-1
- Primeira versão de teste do Pad2PS Connect.
SPEC

  rpmbuild -bb --define "_topdir $topdir" "$topdir/SPECS/pad2ps-connect.spec" >/dev/null
  cp "$topdir/RPMS/x86_64/pad2ps-connect-$VERSION-1.x86_64.rpm" \
    "$DESKTOP/release/Pad2PS-Connect-$VERSION-x86_64.rpm"
  echo "gerado: $DESKTOP/release/Pad2PS-Connect-$VERSION-x86_64.rpm"
}

for target in $TARGETS; do
  case "$target" in
    deb) build_deb ;;
    rpm) build_rpm ;;
    *) echo "alvo desconhecido: $target" >&2; exit 1 ;;
  esac
done
