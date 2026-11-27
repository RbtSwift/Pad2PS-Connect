#!/bin/sh
# Launcher do Pad2PS Connect dentro do sandbox Flatpak.
export TMPDIR="${XDG_RUNTIME_DIR}/app/${FLATPAK_ID}"
exec zypak-wrapper /app/pad2ps-connect/pad2ps-connect "$@"
