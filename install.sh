#!/usr/bin/env bash
set -euo pipefail

if [ "${EUID}" -eq 0 ]; then
  echo "Please do not run as root."
  exit 1
fi

REPO="${REPO:-cajuncanuck/WM3FanControl}"
VERSION="${VERSION_TAG:-latest}"
PACKAGE="WM3FanControl"
PLUGIN_DIR="${HOME}/homebrew/plugins/${PACKAGE}"

if [ "${VERSION}" = "latest" ]; then
  API_URL="https://api.github.com/repos/${REPO}/releases/latest"
else
  API_URL="https://api.github.com/repos/${REPO}/releases/tags/${VERSION}"
fi

RELEASE_JSON=$(curl -fsSL "${API_URL}")
if command -v jq >/dev/null 2>&1; then
  RELEASE_TAG=$(echo "${RELEASE_JSON}" | jq -r '.tag_name')
  RELEASE_URL=$(echo "${RELEASE_JSON}" | jq -r '.assets[] | select(.name | endswith(".tar.gz")) | .browser_download_url' | head -n 1)
else
  RELEASE_TAG=$(echo "${RELEASE_JSON}" | grep '"tag_name"' | head -n 1 | cut -d '"' -f 4)
  RELEASE_URL=$(echo "${RELEASE_JSON}" | grep '"browser_download_url"' | grep '\.tar\.gz' | head -n 1 | cut -d '"' -f 4)
fi

if [ -z "${RELEASE_URL}" ] || [ "${RELEASE_URL}" = "null" ]; then
  echo "Failed to locate ${PACKAGE}.tar.gz release asset from ${API_URL}" >&2
  exit 1
fi

TMP_DIR=$(mktemp -d)
trap 'rm -rf "${TMP_DIR}"' EXIT

echo "Downloading ${PACKAGE} ${RELEASE_TAG}..."
curl -fsSL "${RELEASE_URL}" -o "${TMP_DIR}/${PACKAGE}.tar.gz"

sudo rm -rf "${PLUGIN_DIR}"
sudo mkdir -p "${HOME}/homebrew/plugins"
sudo tar --no-same-owner -xzf "${TMP_DIR}/${PACKAGE}.tar.gz" -C "${HOME}/homebrew/plugins/"
sudo chown -R root:root "${PLUGIN_DIR}"
sudo systemctl restart plugin_loader.service

echo "Installed ${PACKAGE} ${RELEASE_TAG}."
