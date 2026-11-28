import { webApps } from '../webView/webAppCatalog';

export const categories = ['Productivity', 'Media', 'Utilities', 'Developer', 'Communication', 'Social', 'Games'] as const;
export type Category = typeof categories[number];

interface Listing {
  category: Category;
  description: string;
  kind?: 'Web app';
}

export const listings: Record<string, Listing> = {
  ...Object.fromEntries(webApps.map(app => [app.id, {
    category: app.category, description: app.description, kind: 'Web app' as const,
  }])),
  explorer: { category: 'Utilities', description: 'Organize files and folders.' },
  developer: { category: 'Developer', description: 'Meet the developer behind StiyaOS.' },
  chrome: { category: 'Utilities', description: 'Browse with tabs, bookmarks, and history.' },
  terminal: { category: 'Developer', description: 'Run commands in the Stiya terminal.' },
  taskmanager: { category: 'Utilities', description: 'View running apps and manage Linux processes.' },
  chat: { category: 'Communication', description: 'Organize conversations and schedule meetings.' },
  settings: { category: 'Utilities', description: 'Manage your StiyaOS preferences.' },
  vscode: { category: 'Developer', description: 'Edit code in Visual Studio Code for the web.', kind: 'Web app' },
  notepad: { category: 'Productivity', description: 'Write, format, and organize your notes.' },
  calculator: { category: 'Utilities', description: 'Calculate with scientific tools, bitwise operations, and unit conversion.' },
  calendar: { category: 'Productivity', description: 'Browse dates and plan your schedule.' },
  clock: { category: 'Utilities', description: 'Check the time, set alarms, and start timers.' },
  camera: { category: 'Media', description: 'Capture photos and video from your camera.' },
  gallery: { category: 'Media', description: 'Browse and organize your photos.' },
  video: { category: 'Media', description: 'Play video files and manage your queue.' },
  music: { category: 'Media', description: 'Listen to tracks and manage playlists.' },
  youtube: { category: 'Media', description: 'Browse and watch videos on YouTube.', kind: 'Web app' },
  games: { category: 'Games', description: 'Find something to play in Stiya’s game library.' },
  mail: { category: 'Communication', description: 'Read and send email with Gmail.', kind: 'Web app' },
  meet: { category: 'Communication', description: 'Join video calls with Google Meet.', kind: 'Web app' },
  whatsapp: { category: 'Communication', description: 'Open your WhatsApp chats on the web.', kind: 'Web app' },
  facebook: { category: 'Social', description: 'Follow friends and communities on Facebook.', kind: 'Web app' },
  instagram: { category: 'Social', description: 'Browse photos, stories, and reels.', kind: 'Web app' },
  reddit: { category: 'Social', description: 'Explore topics and discussions on Reddit.', kind: 'Web app' },
  linkedin: { category: 'Social', description: 'Connect with your professional network.', kind: 'Web app' },
  docs: { category: 'Productivity', description: 'Write and collaborate on Google Docs.', kind: 'Web app' },
  sheets: { category: 'Productivity', description: 'Work with spreadsheets in Google Sheets.', kind: 'Web app' },
  slides: { category: 'Productivity', description: 'Create and present Google Slides.', kind: 'Web app' },
  forms: { category: 'Productivity', description: 'Create surveys and quizzes with Google Forms.', kind: 'Web app' },
  drive: { category: 'Productivity', description: 'Access and share files in Google Drive.', kind: 'Web app' },
  map: { category: 'Utilities', description: 'Find places and get directions with Google Maps.', kind: 'Web app' },
  github: { category: 'Developer', description: 'Browse repositories and collaborate on code.', kind: 'Web app' },
  firebase: { category: 'Developer', description: 'Open your development workspace in Firebase Studio.', kind: 'Web app' },
};
