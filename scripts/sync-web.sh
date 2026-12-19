#!/usr/bin/env bash
# Menyalin versi terbaru Wara web (repo ihsanbil/kasir-suara) ke folder web/.
# Pakai: scripts/sync-web.sh /path/ke/kasir-suara
set -euo pipefail
SRC="${1:?Beri lokasi folder kasir-suara}"
DEST="$(cd "$(dirname "$0")/.." && pwd)/web"
find "$DEST" -mindepth 1 -maxdepth 1 ! -name node_modules ! -name dist -exec rm -rf {} +
(cd "$SRC" && tar --exclude=.git --exclude=node_modules --exclude=dist -cf - .) | tar -xf - -C "$DEST"
git -C "$SRC" rev-parse HEAD > "$DEST/.sumber-commit"
echo "web/ sekarang sama dengan kasir-suara $(cat "$DEST/.sumber-commit")"
echo "Cek tambalan aplikasi: for p in web-patches/*.patch; do git apply --check \"\$p\"; done"
