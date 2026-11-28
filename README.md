# StiyaOS

**A desktop environment built with React, TypeScript, and Electron, packaged as a Debian 13 live image.**

Developed by [Harsh Kumar Singh](https://github.com/ryoharsh) as a Diploma in Computer Science & Engineering project. StiyaOS combines an original desktop shell, built-in applications, and Linux system integration. You can preview the interface in a browser, run the full desktop in Electron, or boot the ISO in a virtual machine.

![StiyaOS running in a VMware guest, with desktop shortcuts, a taskbar, and system controls](images/vmware/stiyaos-desktop.webp)

[VMware showcase](#vmware-showcase) · [Run locally](#run-locally) · [Build the ISO](#build-and-boot-the-iso) · [Roadmap](#roadmap) · [Project report](StiyaOS%20Project%20Report.pdf)

## VMware showcase

These are frames from the project's VMware Workstation recordings. They follow the live image from Debian startup to the StiyaOS desktop and show the Start menu, Notepad, and dark Settings running in the guest.

| Debian live startup | Start menu and app discovery |
| --- | --- |
| ![Debian 13 Trixie live image starting in VMware Workstation](images/vmware/debian-live-boot.webp) | ![StiyaOS Start menu with search, recent apps, and app shortcuts](images/vmware/start-menu.webp) |
| **Notepad in a desktop window** | **Dark mode and taskbar preferences** |
| ![StiyaOS Notepad open in VMware with its editor and notes sidebar](images/vmware/notepad.webp) | ![Dark Settings showing taskbar layout, previews, and app pins](images/vmware/dark-settings.webp) |

The recordings demonstrate a running live session. Installer behavior after reboot, device pairing, and shutdown still need separate VM or hardware verification.

## What works today

| Area | What you can do |
| --- | --- |
| Desktop | Launch apps from Start, desktop shortcuts, or taskbar pins. Move, resize, snap, and manage windows. Customize themes, wallpaper, taskbar layout, and motion. |
| Setup and lock screen | Set up the desktop and choose a PIN, pattern, or password. Manage additional unlock methods in Account Settings after verifying your current credential. These protect access through the Stiya lock screen. Linux account login is handled separately. |
| Productivity and media | Use Notepad, Calculator, Calendar, Clock, Camera, Gallery, Music Player, and Video Player within the Stiya shell. |
| Local file management | On Linux, browse your Home directory, create folders, import and rename files, preview supported content, save copies, and move items to Trash. These operations use the local filesystem. |
| App Store and Browser | Manage launcher entries and add HTTPS web apps. Use tabs, bookmarks, history, private windows, downloads, and site-data controls. The Browser routes guest pop-ups into Stiya tabs. |
| Linux system controls | Use NetworkManager for Wi-Fi and Ethernet, BlueZ for Bluetooth, and Linux radio controls for Airplane mode. The desktop also exposes supported display modes, a process manager, and system power actions. Availability depends on the guest or host hardware and session permissions. |
| Chat and meetings | Create conversations, compose messages, and schedule meetings with a date, duration, and guest list. This preview saves content on the current device. Delivery, invitations, and live calls are future work. |

You can complete first-time setup offline. Choose **Skip network setup**, then **Use a local profile**. The existing device name and unlock steps save your profile on this device. Connect a Stiya account later from **Settings → Account settings**. Registration, online sign-in, recovery, and cloud storage require the separate Stiya backend.

## Engineering overview

- **Desktop shell.** React renders the desktop, window chrome, and apps. A shared window manager coordinates focus, sizing, snapping, and restoration. Zustand stores preferences, installed apps, and setup state.
- **Native bridge.** Electron's preload exposes specific actions to the renderer. Main-process handlers check the calling frame and dispatch operations such as local file access, network controls, and browser navigation.
- **Linux packaging.** Debian live-build assembles an amd64 hybrid ISO. Cage hosts the Electron desktop, with a Pixman software-rendering retry for environments where GPU initialization fails.
- **Build validation.** GitHub Actions checks the BIOS and UEFI boot entries, required image files, and SHA-256 checksum before uploading the ISO. A VM boot test covers the graphical session separately.

## Run locally

Use Node.js 24 or newer, npm, and a graphical desktop for Electron.

```bash
git clone https://github.com/ryoharsh/StiyaOS.git
cd StiyaOS
npm ci
npx --no-install install-electron
npm run dev
```

Vite prints a URL for the browser preview. Run Electron to use desktop integration such as embedded webviews and Linux file and device controls. To try the production desktop build, run `npm run build` and then `npx --no-install electron .`.

For account and cloud features, set these values in a local `.env` file before starting Vite:

```dotenv
VITE_API_BASE_URL=http://localhost:3000
VITE_HOST_URL=http://localhost:3000
```

Set both variables to the URL of your Stiya backend. The first is used by the account and file services and the second configures the Axios client. The source includes an optional Gemini integration for development. Keep production service credentials on a server because Vite embeds `VITE_*` values in the client bundle.

## Build and boot the ISO

1. In GitHub Actions, open **Build StiyaOS live ISO** and run the workflow. Download the `stiyaos-live-amd64` artifact from a successful run.
2. Verify the download with `sha256sum -c stiyaos-live-amd64.iso.sha256`.
3. Attach the ISO as a virtual CD in VMware. Allocate at least 4 GB of RAM and leave Secure Boot off for this image. Choose the live session at the boot menu. If the Linux login prompt appears, use `stiya` / `live`.
4. Complete setup with a local profile, then try Start, Notepad, and File Explorer. For online account setup, use an API URL the guest can reach. `localhost` inside the guest points to the guest itself.

The live session clears changes at reboot. The current source also configures Debian's graphical installer for a disk installation. The disk-install acceptance test is to create a user on a blank virtual disk, eject the ISO, boot from that disk, and verify the account and files survive another restart.

See the [live-image build guide](linux/live/README.md) for Debian build dependencies, Linux file behavior, and the VM test procedure.

## Roadmap

| Next milestone | What completion looks like |
| --- | --- |
| Validate an installable release | Boot the ISO under BIOS and UEFI, install to a blank virtual disk, and verify account and file persistence after reboot. |
| Verify Linux hardware integration | Test Wi-Fi, Ethernet, Bluetooth pairing, display modes, audio, and shutdown on real hardware. Record supported devices and known limitations. |
| Deliver online collaboration | Connect Chat to authenticated messaging and delivery status, send meeting invitations, and add a join flow for live calls. |
| Expand beyond the current desktop session | Evaluate a multi-window Wayland compositor for native Linux apps, then test Waydroid and integrate Android app launching if the target system supports it. |

## Verification and source layout

| Command | Coverage |
| --- | --- |
| `npm run build` | TypeScript and production builds for the renderer and Electron. |
| `npm run test:apps` | App installation, uninstallation, icons, and launcher cleanup. |
| `npm run test:profile` | Profile photo validation, cropping, and account isolation. |
| `npm run test:rss` | RSS handling, timeouts, and preview routing. |
| `npm run test:links` | Desktop link routing, Browser reuse, and private-session isolation. |

The regression scripts exercise browser and Electron mocks. Hardware, third-party websites, and full ISO boot are checked separately.

| Path | Responsibility |
| --- | --- |
| [src/](src/) | Desktop shell, applications, setup, settings, and state. |
| [electron/](electron/) | Main and preload processes and Linux integrations. |
| [linux/live/](linux/live/) | Debian image configuration, build script, and session startup. |
| [scripts/](scripts/) | Regression checks. |
| [images/vmware/](images/vmware/) | Cropped stills from the VMware recordings. |

## Project report and screenshots

[Read the StiyaOS Project Report](StiyaOS%20Project%20Report.pdf). The report and screenshots may reflect earlier development stages; the source code describes current behavior.

<details>
<summary>View desktop screenshots</summary>

<img src="images/1.png" alt="StiyaOS screenshot 1" loading="lazy">

<img src="images/2.png" alt="StiyaOS screenshot 2" loading="lazy">

<img src="images/3.png" alt="StiyaOS screenshot 3" loading="lazy">

<img src="images/4.png" alt="StiyaOS screenshot 4" loading="lazy">

<img src="images/5.png" alt="StiyaOS screenshot 5" loading="lazy">

<img src="images/6.png" alt="StiyaOS screenshot 6" loading="lazy">

<img src="images/7.png" alt="StiyaOS screenshot 7" loading="lazy">

<img src="images/8.png" alt="StiyaOS screenshot 8" loading="lazy">

<img src="images/9.png" alt="StiyaOS screenshot 9" loading="lazy">

<img src="images/10.png" alt="StiyaOS screenshot 10" loading="lazy">

<img src="images/11.png" alt="StiyaOS screenshot 11" loading="lazy">

<img src="images/12.png" alt="StiyaOS screenshot 12" loading="lazy">

<img src="images/13.png" alt="StiyaOS screenshot 13" loading="lazy">

<img src="images/14.png" alt="StiyaOS screenshot 14" loading="lazy">

<img src="images/15.png" alt="StiyaOS screenshot 15" loading="lazy">

<img src="images/16.png" alt="StiyaOS screenshot 16" loading="lazy">

<img src="images/17.png" alt="StiyaOS screenshot 17" loading="lazy">

<img src="images/18.png" alt="StiyaOS screenshot 18" loading="lazy">

<img src="images/19.png" alt="StiyaOS screenshot 19" loading="lazy">

<img src="images/20.png" alt="StiyaOS screenshot 20" loading="lazy">

<img src="images/21.png" alt="StiyaOS screenshot 21" loading="lazy">

<img src="images/22.png" alt="StiyaOS screenshot 22" loading="lazy">

<img src="images/23.png" alt="StiyaOS screenshot 23" loading="lazy">

<img src="images/24.png" alt="StiyaOS screenshot 24" loading="lazy">

<img src="images/25.png" alt="StiyaOS screenshot 25" loading="lazy">

<img src="images/26.png" alt="StiyaOS screenshot 26" loading="lazy">

</details>

## Contributing

Fork the repository, create a feature branch, and keep changes focused. Include a clear description, relevant checks, and screenshots for UI changes in your pull request. Review the permissions and restrictions below before reusing the project.

## License

## All Rights Reserved

Copyright © 2026 **StiyaOS**  
Developed by **Harsh Kumar Singh**

StiyaOS is an original academic project developed and submitted by **Harsh Kumar Singh** as part of the Diploma in Computer Science & Engineering curriculum.

### Permissions

- ✅ You may fork this repository for learning, reviewing, and contributing to the project through Pull Requests.
- ✅ Contributions that improve StiyaOS are welcome and will be reviewed before being merged.

### Restrictions

Without prior written permission from the developer, you may **NOT**:

- ❌ Copy or redistribute this project as your own work.
- ❌ Modify and republish this repository under another name.
- ❌ Use this project, in whole or in part, for academic submissions, college projects, competitions, or commercial purposes.
- ❌ Remove or alter the original copyright notices.
- ❌ Claim authorship of any portion of this project.

Any unauthorized use, reproduction, redistribution, or misrepresentation of this project is strictly prohibited.

If you wish to use any part of this project outside of contributing to the official repository, please contact the developer for permission.

<p align="center">
Made with ❤️ by <a href="https://github.com/ryoharsh">Harsh Kumar Singh</a>

⭐ Star the repository if you like the project!
</p>

<p align="center">
<strong>© 2026 StiyaOS. All Rights Reserved.</strong><br>
Developed and maintained by <strong>Harsh Kumar Singh</strong>.
</p>
