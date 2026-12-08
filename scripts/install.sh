#!/usr/bin/env bash
set -euo pipefail

REPO_URL="https://github.com/LEFTX1/antigravity-token-heatmap"
PLUGIN_NAME="token-heatmap"
SERVER_NAME="token-heatmap_heatmap"
PLUGIN_DIR="${HOME}/.gemini/config/plugins/${PLUGIN_NAME}"

echo "[token-heatmap] Installing / updating into ${PLUGIN_DIR} ..."
mkdir -p "$(dirname "${PLUGIN_DIR}")"

BACKUP_DATA=""
if [ -d "${PLUGIN_DIR}/data" ]; then
  BACKUP_DATA="$(mktemp -d)"
  cp -a "${PLUGIN_DIR}/data" "${BACKUP_DATA}/data"
fi

if [ -d "${PLUGIN_DIR}/.git" ] && command -v git >/dev/null 2>&1; then
  git -C "${PLUGIN_DIR}" pull --ff-only origin main
else
  TMP_DIR="$(mktemp -d)"
  trap 'rm -rf "${TMP_DIR}"' EXIT
  curl -fsSL "${REPO_URL}/archive/refs/heads/main.zip" -o "${TMP_DIR}/repo.zip"
  unzip -q "${TMP_DIR}/repo.zip" -d "${TMP_DIR}/ext"
  SRC_ROOT="$(find "${TMP_DIR}/ext" -mindepth 1 -maxdepth 1 -type d | head -n 1)"
  mkdir -p "${PLUGIN_DIR}"
  for item in "${SRC_ROOT}"/*; do
    base="$(basename "${item}")"
    case "${base}" in
      data|.git|target) continue ;;
    esac
    rm -rf "${PLUGIN_DIR:?}/${base}"
    cp -a "${item}" "${PLUGIN_DIR}/${base}"
  done
fi

if [ -n "${BACKUP_DATA}" ] && [ -d "${BACKUP_DATA}/data" ]; then
  mkdir -p "${PLUGIN_DIR}/data"
  cp -a "${BACKUP_DATA}/data/." "${PLUGIN_DIR}/data/"
  rm -rf "${BACKUP_DATA}"
fi

if command -v cargo >/dev/null 2>&1; then
  echo "[token-heatmap] Building native Rust binary..."
  (cd "${PLUGIN_DIR}" && cargo build --release --manifest-path rust/Cargo.toml)
  mkdir -p "${PLUGIN_DIR}/bin"
  cp -f "${PLUGIN_DIR}/rust/target/release/token-heatmap" "${PLUGIN_DIR}/bin/token-heatmap"
  chmod +x "${PLUGIN_DIR}/bin/token-heatmap"
  cat > "${PLUGIN_DIR}/mcp_config.json" <<'EOF'
{
  "mcpServers": {
    "heatmap": {
      "command": "bin/token-heatmap",
      "args": [
        "--data_dir=${PLUGIN_DATA}"
      ]
    }
  }
}
EOF
fi

echo "[token-heatmap] Done! Native Rust MCP server installed (zero Python required)."
