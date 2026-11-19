import { cloneElement, isValidElement } from 'react';
import type { AppDefinition } from '../../types';
import { useAppManager } from '../../context/useAppManager';
import { useNotesStore } from '../../apps/notepad/notesStore';
import { listings } from '../../apps/appstore/catalog';
import { settingsSections, type SettingsSection } from '../../apps/settings/settingsSections';

type SearchResult = {
  group: 'Apps' | 'Settings' | 'Notes';
  id: string;
  name: string;
  icon: string;
  open: () => void;
};

function score(name: string, terms: string, query: string): number {
  const title = name.toLowerCase();
  if (title === query) return 4;
  if (title.startsWith(query)) return 3;
  if (title.includes(query)) return 2;
  const searchable = title + ' ' + terms.toLowerCase();
  return query.split(/\s+/).every(part => searchable.includes(part)) ? 1 : 0;
}

export function useStartSearch(apps: Record<string, AppDefinition>, text: string, onClose: () => void) {
  const notes = useNotesStore(state => state.files);
  const { openApp, windowManager } = useAppManager();
  const query = text.trim().toLowerCase();
  if (!query) return [];

  const candidates: (SearchResult & { terms: string })[] = [];
  for (const app of Object.values(apps)) {
    if (!isValidElement(app.component)) continue;
    const listing = listings[app.id];
    candidates.push({ id: app.id, icon: app.icon, name: app.name, group: 'Apps',
      terms: [app.id, listing?.category, listing?.description].join(' '),
      open: () => openApp(app.id) });
  }
  const settings = apps.settings;
  if (settings && isValidElement<{ initialSection?: SettingsSection }>(settings.component)) {
    const component = settings.component;
    for (const section of settingsSections) {
      candidates.push({ id: section.id, name: section.name, terms: section.terms, icon: settings.icon, group: 'Settings',
        open: () => windowManager.openWindow({ ...settings, component: cloneElement(component, { initialSection: section.id }) }) });
    }
  }
  const notepad = apps.notepad;
  if (notepad && isValidElement<{ initialNoteId?: string }>(notepad.component)) {
    const component = notepad.component;
    for (const note of notes) {
      if (note.deleted) continue;
      candidates.push({ id: note.id, name: note.name, terms: [note.folder, ...note.tags].join(' '), icon: notepad.icon, group: 'Notes',
        open: () => windowManager.openWindow({ ...notepad, component: cloneElement(component, { initialNoteId: note.id }) }) });
    }
  }

  return candidates.map(result => ({ ...result, score: score(result.name, result.terms, query) }))
    .filter(result => result.score > 0)
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .map(result => ({ ...result, open: () => { onClose(); result.open(); } }));
}
