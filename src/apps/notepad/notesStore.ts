import { create } from 'zustand';

export interface NoteFile {
  id: string;
  name: string;
  content: string;
  lastModified: Date;
  fileType: string;
  isUnsaved: boolean;
  isFavorite: boolean;
  folder: string;
  tags: string[];
  createdAt: Date | null;
  draft: boolean;
  deleted: boolean;
  wordCount: number;
  charCount: number;
}

const storageKey = 'stiya-notepad-files-v1';

function readLibrary(): { files: NoteFile[]; folders: string[] } {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === null) return { files: [newNote('Untitled-1.txt')], folders: [] };
    const savedLibrary = JSON.parse(saved);
    const notes = Array.isArray(savedLibrary) ? savedLibrary : savedLibrary?.files;
    const folders = Array.isArray(savedLibrary?.folders) ? savedLibrary.folders.filter((folder: unknown) => typeof folder === 'string') : [];
    if (!Array.isArray(notes)) return { files: [], folders };
    const files = notes.flatMap(item => {
      if (typeof item?.id !== 'string' || typeof item.name !== 'string' || typeof item.content !== 'string') return [];
      const modified = new Date(item.lastModified);
      const created = item.createdAt ? new Date(item.createdAt) : null;
      return [{
        ...newNote(item.name, item.content, Number.isFinite(modified.getTime()) ? modified : new Date(), item.id),
        folder: folders.includes(item.folder) ? item.folder : '',
        tags: Array.isArray(item.tags) ? item.tags.filter((tag: unknown) => typeof tag === 'string') : [],
        createdAt: created && Number.isFinite(created.getTime()) ? created : null,
        draft: item.draft === true,
        deleted: item.deleted === true,
        isFavorite: item.isFavorite === true,
        isUnsaved: item.isUnsaved === true,
      }];
    });
    return { files, folders };
  } catch {
    return { files: [], folders: [] };
  }
}

export function fileExtension(name: string) {
  return /\.([^./\\]+)$/.exec(name)?.[1]?.toLowerCase() ?? 'txt';
}

export function textStats(content: string) {
  return { charCount: content.length, wordCount: content.match(/\S+/g)?.length ?? 0 };
}

export function newNote(name: string, content = '', lastModified = new Date(), id = crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2)): NoteFile {
  return { id, name, content, lastModified, createdAt: new Date(), folder: '', tags: [], draft: false, deleted: false, fileType: fileExtension(name), isFavorite: false, isUnsaved: false, ...textStats(content) };
}

export function nextNoteName(files: NoteFile[], fileType: string) {
  let count = 1;
  const names = new Set(files.map(file => file.name.toLowerCase()));
  while (names.has('untitled-' + count + '.' + fileType.toLowerCase())) count++;
  return 'Untitled-' + count + '.' + fileType;
}

export const useNotesStore = create<{
  files: NoteFile[];
  folders: string[];
  addFolder: (path: string) => void;
  storageError: boolean;
  revisions: Record<string, { undo: string[]; redo: string[] }>;
  editNote: (id: string, content: string) => void;
  moveRevision: (id: string, direction: 'undo' | 'redo') => void;
  setFiles: (change: (files: NoteFile[]) => NoteFile[]) => void;
}>((set, get) => ({
  ...readLibrary(),
  storageError: false,
  revisions: {},
  editNote(id, content) {
    const note = get().files.find(file => file.id === id);
    if (!note || note.content === content) return;
    const revisions = get().revisions;
    const undo = revisions[id]?.undo ?? [];
    set({ revisions: { ...revisions, [id]: { undo: [...undo.slice(-39), note.content], redo: [] } } });
    get().setFiles(files => withContent(files, id, content));
  },
  moveRevision(id, direction) {
    const note = get().files.find(file => file.id === id);
    const revisions = get().revisions;
    const history = revisions[id];
    const restored = history?.[direction].at(-1);
    if (!note || !history || restored === undefined) return;
    const opposite = direction === 'undo' ? 'redo' : 'undo';
    set({ revisions: { ...revisions, [id]: { ...history, [direction]: history[direction].slice(0, -1), [opposite]: [...history[opposite], note.content] } } });
    get().setFiles(files => withContent(files, id, restored));
  },
  addFolder(path) {
    const { files, folders } = get();
    if (folders.includes(path)) return;
    const next = [...folders, path];
    set({ folders: next, storageError: !saveLibrary(files, next) });
  },
  setFiles(change) {
    const before = get().files;
    const files = change(before);
    if (files === before) return;
    const storageError = !saveLibrary(files, get().folders);
    const revisions = Object.fromEntries(files.flatMap(file => get().revisions[file.id] ? [[file.id, get().revisions[file.id]]] : []));
    set({ files, storageError, revisions });
  },
 }));

function saveLibrary(files: NoteFile[], folders: string[]) {
  try { localStorage.setItem(storageKey, JSON.stringify({ files, folders })); return true; }
  catch { return false; }
}

function withContent(files: NoteFile[], id: string, content: string) {
  return files.map(file => file.id === id ? { ...file, content, ...textStats(content), isUnsaved: true, lastModified: new Date() } : file);
}
