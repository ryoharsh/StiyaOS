# StiyaOS live image

This is an amd64 Debian 13 (Trixie) live image. The session starts Cage and loads the existing StiyaOS desktop on boot. The live user is local and rebooting clears session changes. Apps that depend on the Stiya backend still need that service. The boot menu starts a temporary live session.

## Local files

File Explorer opens the Linux user's Home directory. Use the existing toolbar to import a file, select a folder and press **F2** to rename it, and use **Save a copy** to write a file to a destination you choose. Delete moves items to Linux Trash. Built-in previews read files up to 64 MiB. Save a copy works with larger files. Home browsing shows regular files and directories and skips hidden items and symbolic links.

## Android apps

The next Android milestone is a persistent Linux installation with a multi-window Wayland compositor. The current Cage session is designed to display one maximized application. On the installed system, verify Android Binder support in the kernel, initialize Waydroid, and test an Android app on the target hardware. Integrate Start and Taskbar with Waydroid's app list and launch commands after both the compositor and runtime are verified. Consult the [Waydroid documentation](https://docs.waydro.id/) for hardware, system image, and app compatibility.

## Build on GitHub

Once these files are on the default branch, open **Actions → Build StiyaOS live ISO → Run workflow**. Download the **stiyaos-live-amd64** artifact after the build finishes. The workflow builds inside a privileged Debian-based container on a GitHub-hosted Linux runner because live-build needs to mount its temporary filesystem. It checks for BIOS and UEFI boot entries, the live kernel, initrd and filesystem, and validates the checksum before upload. These checks do not replace a VM boot test.

## Build on Debian 13

Use an x86_64 Linux machine or VM with Node.js 24+, npm, and Internet access for Debian and npm package downloads. Allow several gigabytes of disk space for the build.

    sudo apt-get update
    sudo apt-get install live-build debootstrap xorriso squashfs-tools isolinux \
      syslinux-common grub-efi-amd64-bin grub-pc-bin dosfstools mtools \
      ca-certificates debian-archive-keyring
    bash linux/live/build.sh

Output goes to `out/live/` by default. Pass an absolute output directory as the first argument to change it.

## Boot test

1. Verify the download with `sha256sum -c stiyaos-live-amd64.iso.sha256`.
2. Mount the ISO as a VM's boot CD. Use a graphical display and at least 4 GB of RAM for the first test. Test legacy BIOS and UEFI separately with Secure Boot off, since this image does not configure signed boot files.
3. Confirm that the boot menu loads, Stiya opens without its setup wizard, and a built-in app such as Calculator opens. On hardware, test Wi-Fi with NetworkManager and audio with PipeWire before distributing the image.
