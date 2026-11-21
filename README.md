# StiyaOS

<p align="center">
  <img src="images/16.png" alt="StiyaOS desktop" width="100%">
</p>

**A desktop environment built with React, TypeScript, and Electron, with a browser preview and a Debian live-image build.**

StiyaOS brings apps, windows, a taskbar, a Start menu, and account settings into one desktop experience. This repository contains the frontend, Electron integration, and Linux live-image tooling. Authentication and cloud file features connect to a separate backend.

## Getting started

### Requirements

- Node.js and npm. The installed Vite version requires Node.js `^20.19.0 || >=22.12.0`.
- A graphical desktop for Electron.
- A running Stiya backend for registration, sign-in, password recovery, and backend file storage.
- Internet access for third-party web apps and online services.

Clone and install dependencies:

```bash
git clone https://github.com/ryoharsh/StiyaOS.git
cd StiyaOS
npm ci
```

Create a local `.env` file if you need to configure services:

```dotenv
VITE_API_BASE_URL=http://localhost:3000
VITE_HOST_URL=http://localhost:3000
VITE_GEMINI_API=your_gemini_api_key
```

| Variable | Purpose |
| --- | --- |
| `VITE_API_BASE_URL` | Authentication and file-service API base URL. Defaults to `http://localhost:3000`. |
| `VITE_HOST_URL` | Base URL used by the separate Axios interceptor client. Defaults to `http://localhost:3000`. |
| `VITE_GEMINI_API` | Gemini key for the Stiya AI client. |

The backend is not included in this repository. Point both API URLs at the appropriate service for your environment. `VITE_*` values are included in the client build; use a backend integration for production AI credentials. Keep your local `.env` out of version control.

Start development:

```bash
npm run dev
```

The Vite Electron plugin starts the desktop app alongside the development server. Open the URL printed by Vite for a browser preview. Embedded webviews, desktop link handling, and native integrations require Electron.

Build and run the desktop app:

```bash
npm run build
npx electron .
```

Preview the built frontend:

```bash
npm run preview
```

Restart Electron after changing main-process or preload code, and restart Vite after changing proxy configuration or environment variables.

## Desktop features

- Open, close, minimize, maximize, resize, focus, and snap application windows. Remember floating window placement.
- Use desktop shortcuts, taskbar pins and previews, Start search, pinned apps, and recent apps.
- Customize themes, accent colors, wallpaper, solid backgrounds, image fit, icon size, desktop items, and taskbar layout.
- Choose a separate lock-screen wallpaper and control the lock-screen clock and date. Enter a PIN using the on-screen keypad or keyboard; Backspace removes a digit.
- Enable or disable the spoken welcome greeting in **Settings → Notifications**.
- Apply shared screen, window, panel, menu, and interaction animations. **Reduce motion** and the system motion preference are respected.
- Configure brightness dimming, time format, notifications, and supported device Wi-Fi controls.

### Account profile photo

Open **Settings → Account settings → Change photo** to choose a PNG, JPEG, WebP, or GIF under 5 MB. Photos are cropped to a square and resized before saving. **Remove photo** restores the default avatar.

The same avatar appears on the lock screen, in quick settings beside the Wi-Fi controls, in the Browser menu, and in Stiya chat. Photos are saved per account **on this device** and retained across sign-out/sign-in; they are not uploaded or synchronized to the account backend.

## Applications

| Area | Included apps |
| --- | --- |
| System | App Store, Settings, File Explorer, Terminal, Developer |
| Productivity | Notepad with rich-text editing, Calculator, Calendar, Clock |
| Media | Camera, Gallery, Music Player, Video Player |
| Internet and games | Browser, Game Center, Stiya AI |
| Google web apps | Gmail, Meet, Docs, Sheets, Slides, Forms, Drive, Maps |
| Social and developer web apps | WhatsApp, Facebook, Instagram, Reddit, LinkedIn, YouTube, GitHub, VS Code Web, Firebase Studio |
| Additional web apps | Notion, Trello, Todoist, Google Keep, Canva, Figma, Photopea, Excalidraw, draw.io, Telegram, Discord, Outlook, Spotify, StackBlitz, CodePen, Wikipedia |

Third-party apps open their online services. Their accounts, availability, playback requirements, and offline support depend on the provider. File features use the available backend or the Linux local-file bridge; see the [live-image guide](linux/live/README.md) for Linux behavior.

### Install and uninstall apps

- Open **App Store → Installed** to manage installed apps.
- Choose **Uninstall** to remove an app from the launcher, desktop shortcuts, taskbar pins, and recent apps, and close its running windows. Your files and website account are kept.
- Reinstall an app from **Explore**. Required system apps stay installed.
- Expand **Install a web app**, enter a name and HTTPS website address, and select **Install app** to add your own website.
- Custom apps use the site's favicon automatically. You can upload a PNG, JPEG, WebP, or GIF icon under 2 MB instead. Uploaded icons are resized and saved; a bundled fallback appears when a website icon fails.

Installation choices and custom app definitions persist on this device. Web-app installation creates StiyaOS launcher entries; it does not install native executable packages or guarantee PWA offline support.

### Browser and link handling

The Browser includes tabs, bookmarks, history, private windows, downloads, and site-data controls. Desktop web links and web-app pop-ups open as Browser tabs, reusing an existing normal Browser window when possible and restoring it if minimized. Pop-ups from a private Browser stay in that private Browser. Native Electron pop-up windows are denied.

### News feed

The Start menu news feed uses Electron's main-process RSS bridge on the desktop. Vite development and preview use a local route for the configured NDTV feed. Normal requests do not depend on a public CORS proxy. Other browser deployments need a server-side feed route or a CORS-enabled feed; Vite's proxy is not part of a static production bundle.

## Commands and checks

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite and the Electron development app. |
| `npm run build` | Type-check and build the frontend and Electron bundles. |
| `npm run build:electron` | Compile Electron sources separately. |
| `npm run preview` | Preview the built frontend. |
| `npm run lint` | Run repository-wide ESLint checks. |
| `npm run test:apps` | Check app installation, uninstallation, icon handling, persistence, and shortcut cleanup. |
| `npm run test:profile` | Check account avatar separation, persistence, cropping, validation, and fallback behavior. |
| `npm run test:rss` | Check the RSS bridge, preview routing, errors, timeouts, and response handling. |
| `npm run test:links` | Check link routing, Browser reuse, private isolation, and native pop-up denial. |

The regression scripts use controlled browser/Electron mocks. They do not verify live third-party sign-in, streaming playback, or hardware behavior.

## Project structure

| Path | Contents |
| --- | --- |
| `src/apps/` | Built-in apps, web-app catalog, Browser, App Store, and Settings. |
| `src/components/` | Window chrome, taskbar, overlays, desktop, profile images, and shared controls. |
| `src/pages/` | Boot, onboarding, login/lock screen, and desktop pages. |
| `src/hooks/` | Window, desktop, panel, device, and link-routing hooks. |
| `src/store/` | Zustand stores for setup, preferences, installed apps, avatars, and other app state. |
| `src/services/` | Backend clients and native file-bridge adapters. |
| `electron/` | Main/preload processes, Wi-Fi, local files, RSS, and web-link handling. |
| `linux/live/` | Debian live-image configuration and build instructions. |
| `scripts/` | Regression checks. |
| `images/` | Project screenshots. |

### Technology

React 19, TypeScript 6, Vite 8, Electron 42, Tailwind CSS 4, Framer Motion, Zustand, and localForage. Apps also use TipTap, Math.js/Nerdamer, Phosphor Icons, and the Google Gen AI client. Exact versions are recorded in [package.json](package.json) and [package-lock.json](package-lock.json).

## Linux live image

The project includes an amd64 Debian 13 live-image build using Cage to run the StiyaOS desktop. See [linux/live/README.md](linux/live/README.md) for build dependencies, GitHub Actions, VM boot checks, local files, and the Android integration roadmap.

Live-session changes are temporary and cleared on reboot. Android/Waydroid integration is a future milestone, not an included app runtime.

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
