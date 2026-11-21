import { bundledWebAppIcons } from './bundledWebAppIcons';
import { defaultAppIcon } from '../../utils/appIcons';
import type { Category } from '../appstore/catalog';

interface WebAppListing {
  id: string;
  name: string;
  url: string;
  category: Category;
  description: string;
  color: string;
  monogram: string;
}

// Official online apps; accounts and offline availability depend on the provider.
export const webApps = [
  {
    "id": "notion",
    "name": "Notion",
    "url": "https://www.notion.so/",
    "category": "Productivity",
    "description": "Organize notes, documents, and projects in your workspace.",
    "color": "#252525",
    "monogram": "N"
  },
  {
    "id": "trello",
    "name": "Trello",
    "url": "https://trello.com/",
    "category": "Productivity",
    "description": "Plan projects and organize tasks with boards and cards.",
    "color": "#0052cc",
    "monogram": "Tr"
  },
  {
    "id": "todoist",
    "name": "Todoist",
    "url": "https://app.todoist.com/",
    "category": "Productivity",
    "description": "Manage to-do lists, projects, and daily tasks.",
    "color": "#c9362b",
    "monogram": "To"
  },
  {
    "id": "keep",
    "name": "Google Keep",
    "url": "https://keep.google.com/",
    "category": "Productivity",
    "description": "Capture quick notes, ideas, and checklists.",
    "color": "#8a6200",
    "monogram": "K"
  },
  {
    "id": "canva",
    "name": "Canva",
    "url": "https://www.canva.com/",
    "category": "Media",
    "description": "Design graphics, presentations, and social posts.",
    "color": "#7d2ae8",
    "monogram": "Ca"
  },
  {
    "id": "figma",
    "name": "Figma",
    "url": "https://www.figma.com/",
    "category": "Productivity",
    "description": "Design interfaces and collaborate on prototypes.",
    "color": "#703bc1",
    "monogram": "Fi"
  },
  {
    "id": "photopea",
    "name": "Photopea",
    "url": "https://www.photopea.com/",
    "category": "Media",
    "description": "Edit photos and layered image documents online.",
    "color": "#14766e",
    "monogram": "Ph"
  },
  {
    "id": "excalidraw",
    "name": "Excalidraw",
    "url": "https://excalidraw.com/",
    "category": "Productivity",
    "description": "Sketch ideas and diagrams on a collaborative whiteboard.",
    "color": "#6654c0",
    "monogram": "Ex"
  },
  {
    "id": "drawio",
    "name": "draw.io",
    "url": "https://app.diagrams.net/",
    "category": "Productivity",
    "description": "Create flowcharts, network diagrams, and database models.",
    "color": "#b85400",
    "monogram": "Di"
  },
  {
    "id": "telegram",
    "name": "Telegram",
    "url": "https://web.telegram.org/",
    "category": "Communication",
    "description": "Access your Telegram messages, groups, and channels.",
    "color": "#1676aa",
    "monogram": "Tg"
  },
  {
    "id": "discord",
    "name": "Discord",
    "url": "https://discord.com/app",
    "category": "Communication",
    "description": "Connect with friends and communities in Discord.",
    "color": "#5865f2",
    "monogram": "Dc"
  },
  {
    "id": "outlook",
    "name": "Outlook",
    "url": "https://outlook.live.com/mail/",
    "category": "Communication",
    "description": "Read and send email with Outlook on the web.",
    "color": "#0067b8",
    "monogram": "O"
  },
  {
    "id": "spotify",
    "name": "Spotify",
    "url": "https://open.spotify.com/",
    "category": "Media",
    "description": "Open the Spotify web player for music and podcasts.",
    "color": "#166534",
    "monogram": "Sp"
  },
  {
    "id": "stackblitz",
    "name": "StackBlitz",
    "url": "https://stackblitz.com/",
    "category": "Developer",
    "description": "Open online development environments for web projects.",
    "color": "#1269c7",
    "monogram": "Sb"
  },
  {
    "id": "codepen",
    "name": "CodePen",
    "url": "https://codepen.io/",
    "category": "Developer",
    "description": "Build and explore web projects in an online code editor.",
    "color": "#30343b",
    "monogram": "Cp"
  },
  {
    "id": "wikipedia",
    "name": "Wikipedia",
    "url": "https://www.wikipedia.org/",
    "category": "Utilities",
    "description": "Explore encyclopedia articles in your preferred language.",
    "color": "#454851",
    "monogram": "W"
  }
] as const satisfies readonly WebAppListing[];

// Every catalog app has a bundled icon that works without an external request.
export function webAppIcon(app: { id?: string }) {
  return bundledWebAppIcons[app.id ?? ''] || defaultAppIcon;
}
