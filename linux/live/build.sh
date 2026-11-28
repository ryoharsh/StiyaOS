#!/usr/bin/env bash
set -euo pipefail

if [[ $(uname -s) != Linux || $(uname -m) != x86_64 ]]; then
  printf 'Build this ISO on x86_64 Linux (Debian 13 recommended).\n' >&2
  exit 1
fi

source_dir=$(cd -- "$(dirname -- "$0")" && pwd)
repo_dir=$(cd -- "$source_dir/../.." && pwd)
output_dir=$(realpath -m -- "${1:-$repo_dir/out/live}")
for executable in node npm lb xorriso sha256sum; do
  if ! command -v "$executable" >/dev/null; then
    printf 'Missing build dependency: %s\n' "$executable" >&2
    exit 1
  fi
done
if ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) < 24 ? 1 : 0)'; then
  printf 'Node.js 24 or newer is required for this build.\n' >&2
  exit 1
fi

root=()
if (( EUID != 0 )); then
  sudo -v
  root=(sudo)
fi

mkdir -p -- "$output_dir"
rm -f -- "$output_dir/stiyaos-live-amd64.iso" "$output_dir/stiyaos-live-amd64.iso.sha256"
work_dir=$(mktemp -d "${TMPDIR:-/tmp}/stiya-live.XXXXXXXX")
trap 'if (( $? != 0 )); then printf "Build failed. Work directory: %s\n" "$work_dir" >&2; fi' EXIT
app_dir="$work_dir/app-build"
iso_dir="$work_dir/image"
mkdir -p -- "$app_dir" "$iso_dir"
cp -R -- "$repo_dir"/{package.json,package-lock.json,tsconfig*.json,vite.config.ts,index.html,src,electron,public} "$app_dir/"

(
  cd -- "$app_dir"
  env -u ELECTRON_SKIP_BINARY_DOWNLOAD npm ci --no-audit --no-fund
  # Electron 42 does not download its runtime as an npm install script.
  # Install the Linux runtime explicitly, independent of npm lifecycle settings.
  env -u ELECTRON_OVERRIDE_DIST_PATH ELECTRON_INSTALL_PLATFORM=linux ELECTRON_INSTALL_ARCH=x64 \
    node node_modules/electron/install.js
  if [[ ! -x node_modules/electron/dist/electron || ! -f node_modules/electron/dist/chrome-sandbox ]]; then
    printf 'Electron Linux runtime installation is incomplete.\n' >&2
    exit 1
  fi
  npm run build
)

(
  cd -- "$iso_dir"
  lb config \
    --mode debian \
    --distribution trixie \
    --architectures amd64 \
    --binary-images iso-hybrid \
    --bootloaders "syslinux grub-efi" \
    --archive-areas "main non-free-firmware" \
    --debian-installer live \
    --debian-installer-gui true \
    --iso-application "StiyaOS Live" \
    --iso-volume "STIYAOS_LIVE" \
    --bootappend-live "boot=live components username=stiya hostname=stiyaos live-config.noautologin live-config.nocomponents=sudo"

  cp -R -- "$source_dir/config/." config/
  chmod 0755 config/hooks/live/0900-stiya-session.hook.chroot
  chmod 0755 config/includes.chroot/usr/local/bin/stiya-session

  runtime_dir="$iso_dir/config/includes.chroot/opt/stiya"
  packaged_app="$runtime_dir/resources/app"

  mkdir -p -- "$packaged_app"
  cp -R -- "$app_dir/node_modules/electron/dist/." "$runtime_dir/"
  cp -R -- "$app_dir/dist" "$app_dir/dist-electron" "$packaged_app/"
  node -e 'const {name,version,type,main}=require(process.argv[1]); process.stdout.write(JSON.stringify({name,version,type,main,productName:"StiyaOS"}))' \
    "$app_dir/package.json" > "$packaged_app/package.json"

  test -x "$runtime_dir/electron"
  test -f "$runtime_dir/chrome-sandbox"
  test -f "$packaged_app/dist/index.html"
  if grep -Eq '(src|href)="/assets/' "$packaged_app/dist/index.html"; then
    printf 'The renderer contains root-relative asset URLs and cannot load from file://.\n' >&2
    exit 1
  fi
  test -f "$packaged_app/dist-electron/main.js"
  if [[ ! -f "$packaged_app/dist-electron/preload.mjs" && ! -f "$packaged_app/dist-electron/preload.js" ]]; then
    printf 'The Electron preload was not generated.\n' >&2
    exit 1
  fi

  "${root[@]}" lb build
  built_iso="$iso_dir/live-image-amd64.hybrid.iso"
  test -s "$built_iso"
  boot_entries=$(xorriso -indev "$built_iso" -report_el_torito plain)
  grep -Eq 'El Torito boot img.*BIOS' <<< "$boot_entries"
  grep -Eq 'El Torito boot img.*UEFI' <<< "$boot_entries"
  iso_files=$(xorriso -indev "$built_iso" -find /live -type f)
  grep -Eq "/live/vmlinuz[^/']*'?$" <<< "$iso_files"
  grep -Eq "/live/initrd[^/']*'?$" <<< "$iso_files"
  grep -Eq "/live/filesystem\.squashfs'?$" <<< "$iso_files"
  installer_files=$(xorriso -indev "$built_iso" -find /install -type f)
  for entry in /install/vmlinuz /install/initrd.gz /install/gtk/vmlinuz /install/gtk/initrd.gz; do
    if ! grep -Fxq -e "$entry" -e "'$entry'" <<< "$installer_files"; then
      printf 'Missing Debian Installer file: %s\n' "$entry" >&2
      exit 1
    fi
  done

  install -m 0644 -- "$built_iso" "$output_dir/stiyaos-live-amd64.iso"
  cd -- "$output_dir"
  sha256sum stiyaos-live-amd64.iso > stiyaos-live-amd64.iso.sha256
  sha256sum -c stiyaos-live-amd64.iso.sha256
)

printf 'Built %s/stiyaos-live-amd64.iso\n' "$output_dir"
"${root[@]}" rm -rf -- "$work_dir"
