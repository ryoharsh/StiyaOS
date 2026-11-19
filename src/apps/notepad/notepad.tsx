import React, { useState, useRef, useId, useCallback, useEffect } from 'react';
import {
  FileTextIcon,
  FolderOpenIcon,
  ArrowCounterClockwiseIcon,
  ArrowClockwiseIcon,
  MagnifyingGlassIcon,
  GearIcon,
  PlusIcon,
  XIcon,
  CodeIcon,
  CheckIcon,
  WarningIcon,
  InfoIcon,
  CaretLeftIcon,
  CaretRightIcon,
  KeyboardIcon,
  FileCssIcon,
  FileHtmlIcon,
  FileJsIcon,
  FilePyIcon,
  FileJsxIcon,
  FileTextIcon as FileTxt,
  MinusIcon,
  NotepadIcon,
  StarIcon,
  ClockIcon,
  SunIcon,
  MoonIcon,
  PencilSimpleIcon,
  SidebarSimpleIcon,
  DotsThreeIcon,
  DownloadSimpleIcon,
  PaintBrushIcon,
  BookOpenIcon,
  FolderIcon,
  TrashIcon,
} from '@phosphor-icons/react';

import { fileExtension, newNote, nextNoteName, useNotesStore, type NoteFile } from './notesStore';
import type { Editor } from '@tiptap/react';
import { RichNoteEditor, RichNoteTools } from './RichNoteEditor';
import './notepad.css';

const editedDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

interface FindReplaceState {
  findText: string;
  replaceText: string;
  caseSensitive: boolean;
  wholeWord: boolean;
  useRegex: boolean;
  currentMatch: number;
  totalMatches: number;
  matchPositions: Array<{ start: number; end: number }>;
}

type Notification = { type: 'success' | 'error' | 'info' | 'warning'; message: string; restoreId?: string };

const notificationIcons = { success: CheckIcon, error: WarningIcon, info: InfoIcon, warning: WarningIcon };

interface EditorSettings {
  fontSize: number;
  fontFamily: string;
  wordWrap: boolean;
  showLineNumbers: boolean;
  showMiniMap: boolean;
  tabSize: number;
  highlightActiveLine: boolean;
  showWhitespace: boolean;
}

const NotepadApp: React.FC<{ initialFile?: File; initialNoteId?: string }> = ({ initialFile, initialNoteId }) => {
  const fontSizeId = useId();
  const settingsTitleId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const findInputRef = useRef<HTMLInputElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const librarySearch = useRef<HTMLInputElement>(null);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const settingsHeading = useRef<HTMLHeadingElement>(null);
  const closedNoteHeading = useRef<HTMLHeadingElement>(null);

  const files = useNotesStore(state => state.files);
  const setFiles = useNotesStore(state => state.setFiles);
  const storageError = useNotesStore(state => state.storageError);
  const folders = useNotesStore(state => state.folders);
  const addFolder = useNotesStore(state => state.addFolder);
  const [selectedFileId, setActiveFileId] = useState<string | null | undefined>(initialNoteId);
  const [libraryView, setLibraryView] = useState<'library' | 'recent' | 'drafts' | 'deleted'>('library');
  const availableFiles = files.filter(file => file.deleted === (libraryView === 'deleted'));
  const activeFileId = selectedFileId === null ? null : availableFiles.find(file => file.id === selectedFileId)?.id ?? availableFiles[0]?.id ?? null;
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [query, setQuery] = useState('');
  const [reading, setReading] = useState(true);
  const [richEditor, setRichEditor] = useState<Editor | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [folderForm, setFolderForm] = useState<{ name: string; parent: string } | null>(null);
  const [organizing, setOrganizing] = useState<{ id: string; folder: string; tags: string } | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [showFindReplace, setShowFindReplace] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [findReplace, setFindReplace] = useState<FindReplaceState>({
    findText: '',
    replaceText: '',
    caseSensitive: false,
    wholeWord: false,
    useRegex: false,
    currentMatch: 0,
    totalMatches: 0,
    matchPositions: []
  });
  const history = useNotesStore(state => activeFileId ? state.revisions[activeFileId] : undefined);
  const undoStack = history?.undo ?? [];
  const redoStack = history?.redo ?? [];
  const [notification, setNotification] = useState<Notification | null>(null);
  const [toastPaused, setToastPaused] = useState(false);
  const restoreId = notification?.restoreId;
  const NotificationIcon = notification ? notificationIcons[notification.type] : null;
  const [editorSettings, setEditorSettings] = useState<EditorSettings>({
    fontSize: 14,
    fontFamily: 'auto',
    wordWrap: true,
    showLineNumbers: true,
    showMiniMap: false,
    tabSize: 2,
    highlightActiveLine: true,
    showWhitespace: false
  });
  const [cursorPosition, setCursorPosition] = useState({ line: 1, column: 1 });
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; fileId: string } | null>(null);
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  const [showSearchHistory, setShowSearchHistory] = useState(false);

  const showNotification = useCallback((type: Notification['type'], message: string, restoreId?: string) => {
    setToastPaused(false);
    setNotification({ type, message, restoreId });
  }, []);

  useEffect(() => {
    if (!notification || toastPaused) return;
    const timeout = window.setTimeout(() => setNotification(null), notification.restoreId ? 8000 : 4500);
    return () => window.clearTimeout(timeout);
  }, [notification, toastPaused]);

  useEffect(() => {
    if (showSettings) settingsHeading.current?.focus();
  }, [showSettings]);

  useEffect(() => { if (searchOpen) librarySearch.current?.focus(); }, [searchOpen, libraryOpen]);
  useEffect(() => {
    if (!menuOpen) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) setMenuOpen(false);
    };
    document.addEventListener('pointerdown', dismiss, true);
    return () => document.removeEventListener('pointerdown', dismiss, true);
  }, [menuOpen]);

  const activeFile = files.find(file => file.id === activeFileId);

  const prose = activeFile?.fileType === 'txt' || activeFile?.fileType === 'md';
  const displayTitle = activeFile && (prose ? activeFile.name.replace(/\.(txt|md)$/i, '') || activeFile.name : activeFile.name);
  const isReading = Boolean(activeFile?.deleted || (reading && prose && activeFile?.content));
  const searchTerm = query.trim().toLowerCase();
  const visibleFiles = availableFiles.filter(file =>
    (libraryView !== 'drafts' || file.draft) &&
    (!searchTerm || [file.name, file.content, file.folder, ...file.tags].some(value => value.toLowerCase().includes(searchTerm))))
    .sort((a, b) => b.lastModified.getTime() - a.lastModified.getTime());
  const isLibrary = libraryView === 'library' && !searchTerm;
  const favoriteFiles = visibleFiles.filter(file => file.isFavorite);
  const draftCount = files.filter(file => file.draft && !file.deleted).length;
  const deletedCount = files.filter(file => file.deleted).length;

  function openLibraryView(view: typeof libraryView) {
    setQuery('');
    setSearchOpen(false);
    setLibraryView(view);
    setOrganizing(null);
    setRenaming(null);
    setShowFindReplace(false);
    if (view === 'drafts' || view === 'deleted') {
      const first = files.find(file => view === 'deleted' ? file.deleted : file.draft && !file.deleted);
      if (first) selectNote(first.id, false);
    }
  }

  function createFolder(event: React.FormEvent) {
    event.preventDefault();
    if (!folderForm) return;
    const name = folderForm.name.trim();
    if (!name || name.includes('/')) return;
    const path = [folderForm.parent, name].filter(Boolean).join('/');
    if (folders.includes(path)) {
      showNotification('info', 'A folder with that name already exists here.');
      return;
    }
    addFolder(path);
    setFolderForm(null);
    openLibraryView('library');
  }

  function openOrganization(file: NoteFile) {
    setLibraryOpen(false);
    setRenaming(null);
    setOrganizing({ id: file.id, folder: file.folder, tags: file.tags.join(', ') });
  }

  function organizeNote(event: React.FormEvent) {
    event.preventDefault();
    if (!organizing) return;
    const tags = [...new Set(organizing.tags.split(',').map(tag => tag.trim()).filter(Boolean))];
    setFiles(items => items.map(file => file.id === organizing.id ? { ...file, folder: organizing.folder, tags } : file));
    setOrganizing(null);
  }

  function closeSettings() {
    setShowSettings(false);
    settingsButton.current?.focus();
  }

  function toggleSettings() {
    setShowFindReplace(false);
    setShowSettings(open => !open);
    setLibraryOpen(false);
  }

  function toggleReading() {
    setReading(!isReading);
    if (isReading) window.requestAnimationFrame(() => richEditor?.commands.focus());
    setShowFindReplace(false);
    setShowSettings(false);
  }

  const createNewFile = useCallback((fileType = 'md') => {
    const note = newNote(nextNoteName(useNotesStore.getState().files, fileType));
    setFiles(items => [...items, note]);
    setActiveFileId(note.id);
    setReading(false);
    setLibraryOpen(false);
    window.requestAnimationFrame(() => rootRef.current?.querySelector<HTMLElement>('[aria-label="Note editor"]')?.focus());
    setQuery('');
    setLibraryView('library');
  }, [setFiles]);

  function updateFileContent(content: string) {
    if (activeFileId) useNotesStore.getState().editNote(activeFileId, content);
    setFindReplace(prev => prev.totalMatches ? { ...prev, totalMatches: 0, currentMatch: 0, matchPositions: [] } : prev);
  }
  // File operations
  const openFile = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const openTextFile = useCallback(async (file: File, signal?: AbortSignal) => {
    try {
      const content = await file.text();
      if (signal?.aborted) return;
      const note = newNote(file.name, content, new Date(file.lastModified));
      setFiles(items => [...items, note]);
      setActiveFileId(note.id);
      setLibraryOpen(false);
      setLibraryView('library');
      setQuery('');
    } catch {
      if (!signal?.aborted) showNotification('error', 'Could not open this file.');
    }
  }, [setFiles, showNotification]);

  useEffect(() => {
    if (!initialFile) return;
    const controller = new AbortController();
    void openTextFile(initialFile, controller.signal);
    return () => controller.abort();
  }, [initialFile, openTextFile]);

  const handleFileOpen = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) void openTextFile(file);
  };
  const saveFile = (file = activeFile) => {
    if (!file) return;

    const mimeTypes: Record<string, string> = {
      'txt': 'text/plain',
      'md': 'text/markdown',
      'json': 'application/json',
      'js': 'text/javascript',
      'css': 'text/css',
      'html': 'text/html',
      'py': 'text/x-python',
      'xml': 'application/xml',
      'yaml': 'text/yaml',
      'sql': 'text/x-sql'
    };

    const blob = new Blob([file.content], { type: mimeTypes[file.fileType] || 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    setFiles(items => items.map(note => note.id === file.id ? { ...note, isUnsaved: false } : note));
    showNotification('success', 'Export started');
  };

  function moveToDeleted(fileId: string) {
    setFiles(items => items.map(file => file.id === fileId ? { ...file, deleted: true } : file));
    if (renaming?.id === fileId) setRenaming(null);
    if (organizing?.id === fileId) setOrganizing(null);
    if (activeFileId === fileId) setOpenNote(visibleFiles.find(file => file.id !== fileId)?.id ?? null);
    showNotification('info', 'Note moved to Deleted', fileId);
  }

  function restoreFile(fileId: string, open = true) {
    setFiles(items => items.map(file => file.id === fileId ? { ...file, deleted: false } : file));
    if (open) {
      setLibraryView('library');
      setActiveFileId(fileId);
    }
    showNotification('success', 'Note restored');
  }

  function setOpenNote(id: string | null) {
    setActiveFileId(id);
    setReading(true);
    setShowFindReplace(false);
    setShowSettings(false);
    setOrganizing(null);
    setRenaming(null);
    setCursorPosition({ line: 1, column: 1 });
    setFindReplace(prev => ({ ...prev, totalMatches: 0, currentMatch: 0, matchPositions: [] }));
  }

  function closeNote() {
    setOpenNote(null);
    setLibraryOpen(false);
    setMenuOpen(false);
    setContextMenu(null);
    window.requestAnimationFrame(() => closedNoteHeading.current?.focus());
  }

  function selectNote(id: string, dismissLibrary = true) {
    setOpenNote(id);
    if (dismissLibrary) setLibraryOpen(false);
    if (gutterRef.current) gutterRef.current.scrollTop = 0;
  }

  function renderNote(file: NoteFile) {
    const label = /\.(md|txt)$/i.test(file.name) ? file.name.slice(0, -file.fileType.length - 1) || file.name : file.name;
    return (
      <div className="stiya-notes__note-row" key={file.id} data-active={file.id === activeFileId}>
        <button type="button" className="stiya-notes__note" aria-current={file.id === activeFileId ? 'page' : undefined} title={file.name} onClick={() => selectNote(file.id)} onContextMenu={event => {
          if (file.deleted) return;
          event.preventDefault();
          const area = rootRef.current?.getBoundingClientRect();
          if (area) setContextMenu({ x: Math.max(0, Math.min(event.clientX - area.left, area.width - 178)), y: Math.max(0, Math.min(event.clientY - area.top, area.height - 195)), fileId: file.id });
        }}>
          <span className="stiya-notes__note-icon">{getFileIcon(file.fileType, 14)}</span>
          <span className="stiya-notes__note-name">{label}</span>
        </button>
        {file.id === activeFileId && <button type="button" className="stiya-notes__note-close" title="Close note"
          aria-label={'Close ' + label} onClick={closeNote}>
          <XIcon size={14} aria-hidden />
        </button>}
      </div>
    );
  }

  function renderFolders(parent = ''): React.ReactNode {
    return folders.filter(folder => folder.slice(0, Math.max(0, folder.lastIndexOf('/'))) === parent).map(folder => (
      <details key={folder} className="stiya-notes__folder" open>
        <summary title={folder}><CaretRightIcon size={10} aria-hidden /><FolderIcon size={14} aria-hidden /><span>{folder.split('/').at(-1)}</span></summary>
        <div>{renderFolders(folder)}{visibleFiles.filter(file => file.folder === folder).map(renderNote)}</div>
      </details>
    ));
  }

  function renameNote(event: React.FormEvent) {
    event.preventDefault();
    if (!renaming?.name.trim()) return;
    const name = renaming.name.trim();
    setFiles(items => items.map(file => file.id === renaming.id ? { ...file, name, fileType: fileExtension(name), isUnsaved: true } : file));
    setRenaming(null);
  }

  function toggleFavorite(id: string) {
    setFiles(items => items.map(file => file.id === id ? { ...file, isFavorite: !file.isFavorite } : file));
  }

  function duplicate(file: NoteFile) {
    const suffix = '.' + file.fileType;
    const base = file.name.toLowerCase().endsWith(suffix) ? file.name.slice(0, -suffix.length) : file.name;
    const names = new Set(useNotesStore.getState().files.map(note => note.name.toLowerCase()));
    let name = base + ' copy' + suffix;
    for (let index = 2; names.has(name.toLowerCase()); index++) name = base + ' copy ' + index + suffix;
    const note = { ...newNote(name, file.content), folder: file.folder, tags: file.tags, draft: file.draft };
    setFiles(items => [...items, note]);
    setActiveFileId(note.id);
    setReading(false);
    setLibraryOpen(false);
    setQuery('');
    setLibraryView('library');
  }

  function moveRevision(direction: 'undo' | 'redo') {
    if (!activeFileId) return;
    useNotesStore.getState().moveRevision(activeFileId, direction);
    setFindReplace(prev => prev.totalMatches ? { ...prev, totalMatches: 0, currentMatch: 0, matchPositions: [] } : prev);
  }
  const undo = () => moveRevision('undo');
  const redo = () => moveRevision('redo');
  async function copyOrCut(cut: boolean) {
    if (prose && richEditor?.isEditable) {
      const editor = richEditor;
      const { doc, selection } = editor.state;
      if (selection.empty) return;
      try {
        await navigator.clipboard.writeText(doc.textBetween(selection.from, selection.to, '\n'));
        if (cut && !editor.isDestroyed && editor.isEditable && editor.state.doc === doc && editor.state.selection.eq(selection)) {
          editor.chain().focus().deleteSelection().run();
        }
      } catch { showNotification('error', 'Could not write to the clipboard.'); }
      return;
    }
    const editor = textareaRef.current;
    if (!editor || !activeFileId) return;
    const { value, selectionStart, selectionEnd } = editor;
    if (selectionStart === selectionEnd) return;
    try {
      await navigator.clipboard.writeText(value.slice(selectionStart, selectionEnd));
      if (cut && editor === textareaRef.current && value === editor.value) {
        updateFileContent(value.slice(0, selectionStart) + value.slice(selectionEnd));
        editor.focus();
      }
    } catch { showNotification('error', 'Could not write to the clipboard.'); }
  }

  async function pasteText() {
    const rich = prose ? richEditor : null;
    const editor = textareaRef.current;
    if (!rich && !editor) return;
    try {
      const text = await navigator.clipboard.readText();
      if (rich && !rich.isDestroyed && rich.isEditable) {
        rich.view.pasteText(text);
        rich.commands.focus();
      }
      if (!editor || editor !== textareaRef.current) return;
      const { value, selectionStart, selectionEnd } = editor;
      updateFileContent(value.slice(0, selectionStart) + text + value.slice(selectionEnd));
      editor.focus();
    } catch { showNotification('error', 'Could not read from the clipboard.'); }
  }

  function getFindPattern() {
    const flags = findReplace.caseSensitive ? 'g' : 'gi';
    let pattern: RegExp;

    if (findReplace.useRegex) {
      pattern = new RegExp(findReplace.findText, flags);
    } else if (findReplace.wholeWord) {
      pattern = new RegExp(`\\b${findReplace.findText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, flags);
    } else {
      pattern = new RegExp(findReplace.findText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags);
    }
    return pattern;
  }

  function findMatches(pattern: RegExp) {
    if (prose && richEditor) {
      const matches: Array<{ start: number; end: number; text: string; index: number }> = [];
      richEditor.state.doc.descendants((node, position) => {
        if (!node.isTextblock) return;
        const text = node.textBetween(0, node.content.size, '', '\n');
        for (const match of text.matchAll(pattern)) {
          const start = position + 1 + match.index;
          matches.push({ start, end: start + match[0].length, text, index: match.index });
        }
        return false;
      });
      return matches;
    }
    const text = activeFile?.content ?? '';
    return [...text.matchAll(pattern)].map(match => ({
      start: match.index, end: match.index + match[0].length, text, index: match.index,
    }));
  }

  function focusMatch(match: { start: number; end: number }) {
    if (prose && richEditor) {
      richEditor.chain().setTextSelection({ from: match.start, to: match.end }).focus().scrollIntoView().run();
      return;
    }
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.setSelectionRange(match.start, match.end);
    textarea.focus();
    textarea.scrollTop = Math.max(0, (match.start / Math.max(1, textarea.value.length)) * textarea.scrollHeight - textarea.clientHeight / 2);
  }

  function performFind() {
    if (!activeFile || !findReplace.findText || (prose && !richEditor)) return;
    try {
      const matches = findMatches(getFindPattern()).map(({ start, end }) => ({ start, end }));
      setFindReplace(prev => ({
        ...prev,
        totalMatches: matches.length,
        currentMatch: matches.length > 0 ? 1 : 0,
        matchPositions: matches,
      }));
      if (matches.length) focusMatch(matches[0]);
      if (!searchHistory.includes(findReplace.findText)) {
        setSearchHistory(prev => [findReplace.findText, ...prev].slice(0, 10));
      }
    } catch {
      showNotification('error', 'Invalid search pattern');
    }
  }

  function navigateMatch(direction: 'next' | 'prev') {
    const { matchPositions, currentMatch, totalMatches } = findReplace;
    if (!totalMatches) return;
    const offset = direction === 'next' ? 1 : -1;
    const nextIndex = (currentMatch - 1 + offset + totalMatches) % totalMatches;
    setFindReplace(prev => ({ ...prev, currentMatch: nextIndex + 1 }));
    focusMatch(matchPositions[nextIndex]);
  }

  function replaceCurrent() {
    if (!activeFile || !findReplace.findText) return;
    const match = findReplace.matchPositions[findReplace.currentMatch - 1];
    if (!match) return;
    if (prose && richEditor?.isEditable) {
      const { state, view } = richEditor;
      view.dispatch(state.tr.insertText(findReplace.replaceText, match.start, match.end));
    } else if (!prose) {
      updateFileContent(activeFile.content.slice(0, match.start) + findReplace.replaceText + activeFile.content.slice(match.end));
    }
    setFindReplace(prev => ({ ...prev, totalMatches: 0, currentMatch: 0, matchPositions: [] }));
    showNotification('success', 'Replaced occurrence');
  }

  function replaceAll() {
    if (!activeFile || !findReplace.findText) return;
    try {
      const pattern = getFindPattern();
      const matches = findMatches(pattern);
      if (prose && richEditor?.isEditable && matches.length) {
        const { state, view } = richEditor;
        const transaction = state.tr;
        const atMatch = new RegExp(pattern.source, pattern.flags.replace('g', '') + 'y');
        for (const { start, end, text, index } of matches.toReversed()) {
          let replacement = findReplace.replaceText;
          if (findReplace.useRegex) {
            atMatch.lastIndex = index;
            const replaced = text.replace(atMatch, replacement);
            replacement = replaced.slice(index, replaced.length - (text.length - index - (end - start)));
          }
          transaction.insertText(replacement, start, end);
        }
        view.dispatch(transaction);
      } else if (!prose) {
        const replacement = findReplace.replaceText;
        updateFileContent(findReplace.useRegex
          ? activeFile.content.replace(pattern, replacement)
          : activeFile.content.replace(pattern, () => replacement));
      }
      setFindReplace(prev => ({ ...prev, totalMatches: 0, currentMatch: 0, matchPositions: [] }));
      showNotification('success', `Replaced ${matches.length} occurrence(s)`);
    } catch {
      showNotification('error', 'Invalid search pattern');
    }
  }

  // Cursor position tracking
  const handleCursorChange = useCallback(() => {
    if (textareaRef.current) {
      const textarea = textareaRef.current;
      const textBeforeCursor = textarea.value.substring(0, textarea.selectionStart);
      const lines = textBeforeCursor.split('\n');
      const currentLine = lines.length;
      const currentColumn = lines[lines.length - 1].length + 1;
      setCursorPosition({ line: currentLine, column: currentColumn });
    }
  }, []);

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented) return;
    if (event.key === 'Escape') {
      if (showSettings) {
        closeSettings();
        return;
      }
      setLibraryOpen(false);
      setMenuOpen(false);
      setShowFindReplace(false);
      setShowSettings(false);
      setShowShortcuts(false);
      setContextMenu(null);
      setRenaming(null);
      setOrganizing(null);
      setFolderForm(null);
      return;
    }
    if ((!event.ctrlKey && !event.metaKey) || event.altKey || event.nativeEvent.isComposing) return;
    const key = event.key.toLowerCase();
    const target = event.target as HTMLElement;
    if ((key === 'z' || key === 'y') && target !== textareaRef.current && target.closest('input, textarea, select')) return;
    if (key === 'n') createNewFile();
    else if (key === 'o') openFile();
    else if (key === 's') saveFile();
    else if (activeFile?.deleted) return;
    else if (key === 'z' && !event.shiftKey) undo();
    else if (key === 'y' || (key === 'z' && event.shiftKey)) redo();
    else if (key === 'f' || key === 'h') {
      setReading(false);
      setShowSettings(false);
      setShowFindReplace(true);
      window.requestAnimationFrame(() => findInputRef.current?.focus());
    } else return;
    event.preventDefault();
    event.stopPropagation();
  }
  const getFileIcon = (fileType: string, size: number = 20) => {
    const props = { size, weight: 'fill' as const };
    switch (fileType) {
      case 'md': return <FileTextIcon {...props} className="text-blue-400" />;
      case 'js': return <FileJsIcon {...props} className="text-yellow-400" />;
      case 'ts': return <CodeIcon {...props} className="text-blue-500" />;
      case 'css': return <FileCssIcon {...props} className="text-blue-300" />;
      case 'html': return <FileHtmlIcon {...props} className="text-orange-400" />;
      case 'json': return <FileJsxIcon {...props} className="text-yellow-500" />;
      case 'py': return <FilePyIcon {...props} className="text-blue-400" />;
      case 'xml': return <CodeIcon {...props} className="text-orange-500" />;
      case 'yaml': return <CodeIcon {...props} className="text-red-400" />;
      case 'sql': return <CodeIcon {...props} className="text-purple-400" />;
      default: return <FileTxt {...props} className="text-gray-400" />;
    }
  };

  const getSyntaxHighlight = () => {
    if (!activeFile) return '';

    const baseClass = "w-full h-full resize-none outline-none p-4 font-mono leading-relaxed transition-colors duration-200";
    const themeClass = theme === 'dark'
      ? 'bg-gray-900 text-gray-100 placeholder-gray-600 selection:bg-gray-500/30'
      : 'bg-white text-gray-900 placeholder-gray-400 selection:bg-gray-200';

    return `${baseClass} ${themeClass}`;
  };

  const getLineCount = () => {
    if (!activeFile) return 1;
    return activeFile.content.split('\n').length;
  };

  const getMiniMapContent = () => {
    if (!activeFile) return '';
    return activeFile.content.split('\n').map(() => '•').join('\n');
  };

  return (
    <div ref={rootRef} data-theme={theme} aria-label="Stiya Notes" role="region" onKeyDown={handleKeyDown} className={`stiya-notes relative size-full min-h-0 overflow-hidden flex flex-col transition-colors duration-200 ${theme === 'dark' ? 'bg-gray-800 text-white' : 'bg-gray-50 text-gray-900'
      }`}>
      {notification && NotificationIcon && (
        <div className="stiya-notes__toast" data-kind={notification.type}
          onPointerEnter={() => setToastPaused(true)}
          onPointerLeave={event => setToastPaused(event.currentTarget.contains(document.activeElement))}
          onFocus={() => setToastPaused(true)}
          onBlur={event => setToastPaused(event.currentTarget.contains(event.relatedTarget) || event.currentTarget.matches(':hover'))}>
          <span className="stiya-notes__toast-icon"><NotificationIcon size={17} weight="bold" aria-hidden /></span>
          <span className="stiya-notes__toast-message" role={notification.type === 'error' ? 'alert' : 'status'}>{notification.message}</span>
          {restoreId && <button type="button" className="stiya-notes__toast-undo"
            aria-label="Undo moving note to Deleted" onClick={() => restoreFile(restoreId, false)}>Undo</button>}
          <button type="button" className="stiya-notes__action" aria-label="Dismiss notification" onClick={() => setNotification(null)}>
            <XIcon size={15} aria-hidden />
          </button>
        </div>
      )}

      <div className="stiya-notes__layout" data-library-open={libraryOpen}>
        {libraryOpen && <button type="button" className="stiya-notes__scrim" aria-label="Dismiss note list" onClick={() => setLibraryOpen(false)} />}
        <aside className="stiya-notes__library" aria-label="Note list">
          <div className="stiya-notes__library-header">
            <h2><NotepadIcon size={18} aria-hidden /> Notes</h2>
            <button type="button" className="stiya-notes__action" aria-label="Open text file" title="Open text file" onClick={openFile}><FolderOpenIcon size={17} aria-hidden /></button>
            <button type="button" className="stiya-notes__action stiya-notes__compact" aria-label="Close note list" onClick={() => setLibraryOpen(false)}><XIcon size={17} aria-hidden /></button>
          </div>
          <nav className="stiya-notes__navigation" aria-label="Browse notes">
            <button type="button" onClick={() => createNewFile()}><PlusIcon size={15} aria-hidden /> New note</button>
            <button type="button" aria-expanded={searchOpen} onClick={() => {
              if (searchOpen) setQuery('');
              else setLibraryView('library');
              setSearchOpen(!searchOpen);
            }}><MagnifyingGlassIcon size={15} aria-hidden /> Search</button>
            {searchOpen && <label className="stiya-notes__search"><MagnifyingGlassIcon size={14} aria-hidden /><input ref={librarySearch} aria-label="Search notes" placeholder="Search notes" value={query} onChange={event => setQuery(event.target.value)} /></label>}
            <button type="button" aria-pressed={libraryView === 'recent'} onClick={() => openLibraryView(libraryView === 'recent' ? 'library' : 'recent')}><ClockIcon size={15} aria-hidden /> Recent</button>
            <button type="button" aria-pressed={libraryView === 'drafts'} onClick={() => openLibraryView(libraryView === 'drafts' ? 'library' : 'drafts')}><FileTextIcon size={15} aria-hidden /> Drafts <small>{draftCount}</small></button>
            <button type="button" aria-pressed={libraryView === 'deleted'} onClick={() => openLibraryView(libraryView === 'deleted' ? 'library' : 'deleted')}><TrashIcon size={15} aria-hidden /> Deleted <small>{deletedCount}</small></button>
          </nav>
          <div className="stiya-notes__list">
            {isLibrary ? <>
              <section aria-label="Favorites">
                <h3>Favorites</h3>
                {favoriteFiles.length ? favoriteFiles.map(renderNote) : <p className="stiya-notes__no-results">No favorites yet</p>}
              </section>
              <section aria-label="Folders">
                <div className="stiya-notes__section-header">
                  <h3>Folders</h3>
                  <button type="button" className="stiya-notes__action" aria-label="New folder" title="New folder" onClick={() => setFolderForm({name: '', parent: ''})}><PlusIcon size={14} aria-hidden /></button>
                </div>
                {folderForm && <form className="stiya-notes__folder-form" onSubmit={createFolder}>
                  <input aria-label="Folder name" placeholder="Folder name" value={folderForm.name} maxLength={60} onChange={event => setFolderForm({ ...folderForm, name: event.target.value })} autoFocus />
                  <select aria-label="Parent folder" value={folderForm.parent} onChange={event => setFolderForm({ ...folderForm, parent: event.target.value })}>
                    <option value="">Top level</option>
                    {folders.map(folder => <option key={folder}>{folder}</option>)}
                  </select>
                  <div><button type="submit" disabled={!folderForm.name.trim() || folderForm.name.includes('/')}>Create</button><button type="button" onClick={() => setFolderForm(null)}>Cancel</button></div>
                </form>}
                {renderFolders()}
                {visibleFiles.filter(file => !file.folder).map(renderNote)}
                {!folders.length && !visibleFiles.length && <p className="stiya-notes__no-results">No notes yet</p>}
              </section>
            </> : <section aria-label="Filtered notes">
              <div className="stiya-notes__section-header">
                <h3>{searchTerm ? 'Search results' : libraryView === 'recent' ? 'Recent notes' : libraryView === 'drafts' ? 'Drafts' : 'Deleted'}</h3>
                <button type="button" className="stiya-notes__action" aria-label="Back to folders" title="Back to folders" onClick={() => openLibraryView('library')}><XIcon size={14} aria-hidden /></button>
              </div>
              {visibleFiles.map(renderNote)}
              {!visibleFiles.length && <p className="stiya-notes__no-results">{libraryView === 'deleted' ? 'No deleted notes' : 'No matching notes'}</p>}
            </section>}
          </div>
          <div className="stiya-notes__library-footer">
            <button type="button" title="Editor settings" onClick={toggleSettings}><GearIcon size={15} aria-hidden /> Settings</button>
          </div>
        </aside>
        <div className="stiya-notes__workspace">
          <header className="stiya-notes__document">
            <button type="button" className="stiya-notes__action stiya-notes__compact" aria-label="Show note list" aria-expanded={libraryOpen} onClick={() => setLibraryOpen(true)}><SidebarSimpleIcon size={19} aria-hidden /></button>
            <div className="stiya-notes__path">
              <span>{activeFile?.deleted ? 'Deleted' : 'Library'}</span><CaretRightIcon size={11} aria-hidden />
              {activeFile?.folder.split('/').filter(Boolean).map((part, index) => <React.Fragment key={index}><span>{part}</span><CaretRightIcon size={11} aria-hidden /></React.Fragment>)}
              <span title={activeFile?.name}>{activeFile?.name ?? 'Notes'}</span>
            </div>
            {activeFile && <button type="button" className="stiya-notes__action" title="Close note" aria-label="Close open note" onClick={closeNote}><XIcon size={17} aria-hidden /></button>}
            {prose && activeFile.content && !activeFile.deleted && <button type="button" className="stiya-notes__action stiya-notes__mode" aria-label={isReading ? "Edit note" : "Read note"} title={isReading ? "Switch to editing" : "Read with Markdown formatting"} onClick={toggleReading}>
              {isReading ? <PencilSimpleIcon size={16} aria-hidden /> : <BookOpenIcon size={16} aria-hidden />}
              <span>{isReading ? "Edit" : "Read"}</span>
            </button>}
            {activeFile?.deleted && <button type="button" className="stiya-notes__action stiya-notes__mode" onClick={() => restoreFile(activeFile.id)}>Restore</button>}
            {activeFile && !activeFile.deleted && <button type="button" className="stiya-notes__action" aria-label={activeFile.isFavorite ? 'Remove from favorites' : 'Add to favorites'} aria-pressed={activeFile.isFavorite} onClick={() => toggleFavorite(activeFile.id)}><StarIcon size={17} weight={activeFile.isFavorite ? 'fill' : 'regular'} aria-hidden /></button>}
            <button type="button" className="stiya-notes__action" aria-label="Export note" title="Export note (Ctrl+S)" disabled={!activeFile} onClick={() => saveFile()}><DownloadSimpleIcon size={18} aria-hidden /><span className="stiya-notes__export-label">Export</span></button>
            <button type="button" className="stiya-notes__action" ref={settingsButton} aria-label="Editor settings" aria-expanded={showSettings} title="Editor settings" onClick={toggleSettings}><GearIcon size={18} aria-hidden /></button>
            {!activeFile?.deleted && <div ref={menuRef} className="stiya-notes__menu-anchor">
              <button type="button" className="stiya-notes__action" aria-label="More note actions" aria-expanded={menuOpen} onClick={() => setMenuOpen(open => !open)}><DotsThreeIcon size={21} weight="bold" aria-hidden /></button>
              {menuOpen && <div className="stiya-notes__menu stiya-notes__command-list" aria-label="Note actions">
                <button type="button" disabled={!activeFile} onClick={() => { setMenuOpen(false); if (activeFile) setRenaming({ id: activeFile.id, name: activeFile.name }); }}>Rename note</button>
                <button type="button" disabled={!activeFile} onClick={() => { setMenuOpen(false); if (activeFile) duplicate(activeFile); }}>Duplicate note</button>
                <button type="button" disabled={!activeFile || isReading} onClick={() => { setMenuOpen(false); void copyOrCut(false); }}>Copy selection</button>
                <button type="button" disabled={!activeFile || isReading} onClick={() => { setMenuOpen(false); void copyOrCut(true); }}>Cut selection</button>
                <button type="button" disabled={!activeFile || isReading} onClick={() => { setMenuOpen(false); void pasteText(); }}>Paste</button>
                <button type="button" disabled={!activeFile} onClick={() => { setMenuOpen(false); if (activeFile) openOrganization(activeFile); }}>Organize note</button>
                <button type="button" disabled={!activeFile} onClick={() => { setMenuOpen(false); setFiles(items => items.map(file => file.id === activeFileId ? { ...file, draft: !file.draft } : file)); }}>{activeFile?.draft ? 'Unmark draft' : 'Mark as draft'}</button>
                <button type="button" disabled={!activeFile} onClick={() => { setMenuOpen(false); if (activeFile) moveToDeleted(activeFile.id); }}>Move to Deleted</button>
                <button type="button" onClick={() => { setMenuOpen(false); setTheme(theme === 'light' ? 'dark' : 'light'); }}>{theme === 'light' ? 'Dark appearance' : 'Light appearance'}</button>
                <button type="button" onClick={() => { setMenuOpen(false); setShowShortcuts(true); }}>Keyboard shortcuts</button>
              </div>}
            </div>}
          </header>
          {showSettings && (
            <section className="stiya-notes__settings" aria-labelledby={settingsTitleId}>
              <header className="stiya-notes__settings-header">
                <div>
                  <h2 id={settingsTitleId} ref={settingsHeading} tabIndex={-1}>Editor settings</h2>
                  <p>Customize how notes look and how you write.</p>
                </div>
                <button type="button" className="stiya-notes__action" aria-label="Close settings" title="Close settings" onClick={closeSettings}><XIcon size={18} aria-hidden /></button>
              </header>
              <div className="stiya-notes__settings-scroll">
                <div className="stiya-notes__settings-grid">
                  <section className="stiya-notes__settings-card" aria-labelledby={settingsTitleId + '-appearance'}>
                    <h3 id={settingsTitleId + '-appearance'}><PaintBrushIcon size={17} aria-hidden /> Appearance</h3>
                    <div className="stiya-notes__setting-row">
                      <label htmlFor={fontSizeId}>Text size</label>
                      <div className="stiya-notes__size-control">
                        <button type="button" className="stiya-notes__action" aria-label="Decrease text size" disabled={editorSettings.fontSize <= 8} onClick={() => setEditorSettings(prev => ({ ...prev, fontSize: prev.fontSize - 2 }))}><MinusIcon size={15} aria-hidden /></button>
                        <output id={fontSizeId}>{editorSettings.fontSize} px</output>
                        <button type="button" className="stiya-notes__action" aria-label="Increase text size" disabled={editorSettings.fontSize >= 32} onClick={() => setEditorSettings(prev => ({ ...prev, fontSize: prev.fontSize + 2 }))}><PlusIcon size={15} aria-hidden /></button>
                      </div>
                    </div>
                    <label className="stiya-notes__setting-row">Font family
                      <select value={editorSettings.fontFamily} onChange={event => setEditorSettings(prev => ({ ...prev, fontFamily: event.target.value }))}>
                        <option value="auto">Automatic</option>
                        <option value="'JetBrains Mono', 'Fira Code', monospace">JetBrains Mono</option>
                        <option value="'Fira Code', monospace">Fira Code</option>
                        <option value="'Source Code Pro', monospace">Source Code Pro</option>
                        <option value="'Cascadia Code', monospace">Cascadia Code</option>
                        <option value="'Courier New', monospace">Courier New</option>
                        <option value="'Monaco', monospace">Monaco</option>
                      </select>
                    </label>
                    <div className="stiya-notes__setting-row">
                      <span>Theme</span>
                      <div className="stiya-notes__theme-options" role="group" aria-label="Theme">
                        <button type="button" aria-pressed={theme === 'light'} onClick={() => setTheme('light')}><SunIcon size={15} aria-hidden /> Light</button>
                        <button type="button" aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}><MoonIcon size={15} aria-hidden /> Dark</button>
                      </div>
                    </div>
                  </section>
                  <section className="stiya-notes__settings-card" aria-labelledby={settingsTitleId + '-writing'}>
                    <h3 id={settingsTitleId + '-writing'}><PencilSimpleIcon size={17} aria-hidden /> Writing</h3>
                    <label className="stiya-notes__setting-row">Wrap lines
                      <input type="checkbox" checked={editorSettings.wordWrap} onChange={event => setEditorSettings(prev => ({ ...prev, wordWrap: event.target.checked }))} />
                    </label>
                    <label className="stiya-notes__setting-row"><span>Line numbers<small>Plain-text files with wrapping off</small></span>
                      <input type="checkbox" checked={editorSettings.showLineNumbers} onChange={event => setEditorSettings(prev => ({ ...prev, showLineNumbers: event.target.checked }))} />
                    </label>
                    <label className="stiya-notes__setting-row"><span>Minimap<small>Plain-text files in wide windows</small></span>
                      <input type="checkbox" checked={editorSettings.showMiniMap} onChange={event => setEditorSettings(prev => ({ ...prev, showMiniMap: event.target.checked }))} />
                    </label>
                    <label className="stiya-notes__setting-row"><span>Tab width<small>Plain-text files</small></span>
                      <select value={editorSettings.tabSize} onChange={event => setEditorSettings(prev => ({ ...prev, tabSize: Number(event.target.value) }))}>
                        <option value="2">2 spaces</option>
                        <option value="4">4 spaces</option>
                        <option value="8">8 spaces</option>
                      </select>
                    </label>
                  </section>
                  <section className="stiya-notes__settings-card stiya-notes__settings-storage" aria-labelledby={settingsTitleId + '-storage'}>
                    <h3 id={settingsTitleId + '-storage'}><ClockIcon size={17} aria-hidden /> Local storage</h3>
                    <p>{storageError ? 'The last change could not be saved locally.' : 'Notes save automatically on this device.'} Use Export to download a copy.</p>
                    {activeFile && <dl>
                      <div><dt>Words</dt><dd>{activeFile.wordCount}</dd></div>
                      <div><dt>Characters</dt><dd>{activeFile.charCount}</dd></div>
                      <div><dt>Lines</dt><dd>{getLineCount()}</dd></div>
                    </dl>}
                  </section>
                </div>
              </div>
            </section>
          )}
          <div className="stiya-notes__document-content" hidden={showSettings}>
          {activeFile && !isReading && <div className="stiya-notes__toolbar" role="group" aria-label="Editor tools">
            <button type="button" className="stiya-notes__action" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!undoStack.length} onClick={undo}><ArrowCounterClockwiseIcon size={17} aria-hidden /></button>
            <button type="button" className="stiya-notes__action" aria-label="Redo" title="Redo (Ctrl+Y)" disabled={!redoStack.length} onClick={redo}><ArrowClockwiseIcon size={17} aria-hidden /></button>
            <button type="button" className="stiya-notes__action" aria-label="Find and replace" aria-pressed={showFindReplace} title="Find and replace" onClick={() => { setShowSettings(false); setShowFindReplace(!showFindReplace); }}><MagnifyingGlassIcon size={17} aria-hidden /></button>
            {prose && <RichNoteTools editor={richEditor} />}
          </div>}
          {renaming && <form className="stiya-notes__organizer" onSubmit={renameNote}>
            <input className="stiya-notes__rename" aria-label="Note name" value={renaming.name} onChange={event => setRenaming({ ...renaming, name: event.target.value })} maxLength={160} autoFocus />
            <button type="submit" className="stiya-notes__action" disabled={!renaming.name.trim()}>Rename</button>
            <button type="button" className="stiya-notes__action" onClick={() => setRenaming(null)}>Cancel</button>
          </form>}
          {organizing && <form className="stiya-notes__organizer stiya-notes__metadata-form" onSubmit={organizeNote}>
            <label>Folder<select value={organizing.folder} onChange={event => setOrganizing({ ...organizing, folder: event.target.value })}>
              <option value="">Top level</option>
              {folders.map(folder => <option key={folder}>{folder}</option>)}
            </select></label>
            <label>Tags<input aria-label="Tags" value={organizing.tags} placeholder="Separate tags with commas" maxLength={180} onChange={event => setOrganizing({ ...organizing, tags: event.target.value })} /></label>
            <div><button type="submit" className="stiya-notes__action">Save</button><button type="button" className="stiya-notes__action" onClick={() => setOrganizing(null)}>Cancel</button></div>
          </form>}
      {/* Find & Replace Panel */}
      {showFindReplace && (
        <div className={`stiya-notes__panel border-b backdrop-blur-sm p-4 animate-in slide-in-from-top duration-200 ${theme === 'dark' ? 'bg-gray-800/95 border-gray-700/50' : 'bg-white/95 border-gray-200/50'
          }`}>
          <div className="max-w-5xl mx-auto space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <MagnifyingGlassIcon size={20} className="text-blue-500" weight="bold" />
                <h3 className="font-semibold">Find & Replace</h3>
              </div>
              <button
                onClick={() => setShowFindReplace(false)}
                className="p-1.5 rounded-lg hover:bg-gray-700/50 transition-colors"
              >
                <XIcon size={18} />
              </button>
            </div>

            <div className="stiya-notes__panel-grid grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Find Section */}
              <div className="space-y-3">
                <div className="relative">
                  <input
                    type="text"
                    ref={findInputRef}
                    aria-label="Find in note"
                    placeholder="Find..."
                    value={findReplace.findText}
                    onChange={(e) => setFindReplace(prev => ({ ...prev, findText: e.target.value, totalMatches: 0, currentMatch: 0, matchPositions: [] }))}
                    onFocus={() => setShowSearchHistory(true)}
                    onBlur={() => setTimeout(() => setShowSearchHistory(false), 200)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') performFind();
                      else if (e.key === 'Escape') setShowSearchHistory(false);
                    }}
                    className={`w-full pl-10 pr-4 py-2.5 rounded-xl border-2 focus:ring-2 focus:ring-gray-500/50 focus:border-gray-500 transition-all duration-200 ${theme === 'dark'
                        ? 'bg-gray-700/50 border-gray-600 text-white placeholder-gray-400'
                        : 'bg-gray-50 border-gray-300 text-gray-900 placeholder-gray-500'
                      }`}
                  />
                  <MagnifyingGlassIcon size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />

                  {showSearchHistory && searchHistory.length > 0 && (
                    <div className={`absolute top-full left-0 right-0 mt-1 rounded-xl border shadow-lg z-10 overflow-hidden ${theme === 'dark' ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'
                      }`}>
                      {searchHistory.map((item, index) => (
                        <button
                          key={index}
                          onMouseDown={() => setFindReplace(prev => ({ ...prev, findText: item, totalMatches: 0, currentMatch: 0, matchPositions: [] }))}
                          className={`w-full text-left px-4 py-2 text-sm transition-colors ${theme === 'dark' ? 'hover:bg-gray-700' : 'hover:bg-gray-100'
                            }`}
                        >
                          {item}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center space-x-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={findReplace.caseSensitive}
                      onChange={(e) => setFindReplace(prev => ({ ...prev, caseSensitive: e.target.checked, totalMatches: 0, currentMatch: 0, matchPositions: [] }))}
                      className="w-4 h-4 rounded accent-gray-500"
                    />
                    <span className="text-sm">Aa</span>
                  </label>

                  <label className="flex items-center space-x-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={findReplace.wholeWord}
                      onChange={(e) => setFindReplace(prev => ({ ...prev, wholeWord: e.target.checked, totalMatches: 0, currentMatch: 0, matchPositions: [] }))}
                      className="w-4 h-4 rounded accent-gray-500"
                    />
                    <span className="text-sm">Whole Word</span>
                  </label>

                  <label className="flex items-center space-x-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={findReplace.useRegex}
                      onChange={(e) => setFindReplace(prev => ({ ...prev, useRegex: e.target.checked, totalMatches: 0, currentMatch: 0, matchPositions: [] }))}
                      className="w-4 h-4 rounded accent-gray-500"
                    />
                    <span className="text-sm">Regex</span>
                  </label>

                  {findReplace.totalMatches > 0 && (
                    <span className={`text-sm ${theme === 'dark' ? 'text-blue-400' : 'text-gray-700'}`}>
                      {findReplace.currentMatch} of {findReplace.totalMatches}
                    </span>
                  )}
                </div>

                <div className="flex space-x-2">
                  <button
                    onClick={performFind}
                    className="flex-1 px-4 py-2 bg-gray-600 text-white rounded-xl hover:bg-gray-700 transition-colors font-medium"
                  >
                    Find
                  </button>
                  <button
                    onClick={() => navigateMatch('prev')}
                    disabled={findReplace.totalMatches === 0}
                    className="p-2 bg-gray-600/10 text-gray-700 rounded-xl hover:bg-gray-600/20 transition-colors disabled:opacity-50"
                  >
                    <CaretLeftIcon size={20} weight="bold" />
                  </button>
                  <button
                    onClick={() => navigateMatch('next')}
                    disabled={findReplace.totalMatches === 0}
                    className="p-2 bg-gray-600/10 text-gray-700 rounded-xl hover:bg-gray-600/20 transition-colors disabled:opacity-50"
                  >
                    <CaretRightIcon size={20} weight="bold" />
                  </button>
                </div>
              </div>

              {/* Replace Section */}
              <div className="space-y-3">
                <input
                  type="text"
                  placeholder="Replace with..."
                  value={findReplace.replaceText}
                  onChange={(e) => setFindReplace(prev => ({ ...prev, replaceText: e.target.value }))}
                  onKeyDown={(e) => e.key === 'Enter' && replaceCurrent()}
                  className={`w-full px-4 py-2.5 rounded-xl border-2 focus:ring-2 focus:ring-gray-500/50 focus:border-gray-500 transition-all duration-200 ${theme === 'dark'
                      ? 'bg-gray-700/50 border-gray-600 text-white placeholder-gray-400'
                      : 'bg-gray-50 border-gray-300 text-gray-900 placeholder-gray-500'
                    }`}
                />

                <div className="flex space-x-2">
                  <button
                    onClick={replaceCurrent}
                    disabled={findReplace.totalMatches === 0}
                    className="flex-1 px-4 py-2 bg-gray-600 text-white rounded-xl hover:bg-gray-700 transition-colors font-medium disabled:opacity-50"
                  >
                    Replace
                  </button>
                  <button
                    onClick={replaceAll}
                    disabled={!findReplace.findText}
                    className="flex-1 px-4 py-2 bg-gray-600 text-white rounded-xl hover:bg-gray-700 transition-colors font-medium disabled:opacity-50"
                  >
                    Replace All
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Editor Area */}
      <div className="stiya-notes__canvas" data-prose={Boolean(prose)}>
      {activeFile && <header className="stiya-notes__page-heading">
        {!!activeFile.tags.length && <div className="stiya-notes__tags">{activeFile.tags.map(tag => <span className="stiya-notes__file-kind" key={tag}>{tag}</span>)}</div>}
        <h1>{activeFile.deleted ? displayTitle : <button type="button" title="Rename note" onClick={() => setRenaming({ id: activeFile.id, name: activeFile.name })}>{displayTitle}<PencilSimpleIcon size={15} aria-hidden /></button>}</h1>
        <div className="stiya-notes__metadata">
          {activeFile.createdAt && <><time dateTime={activeFile.createdAt.toISOString()}>Created {editedDate.format(activeFile.createdAt)}</time><span aria-hidden>·</span></>}
          <time dateTime={activeFile.lastModified.toISOString()}>Edited {editedDate.format(activeFile.lastModified)}</time>
        </div>
      </header>}
      <div className="stiya-notes__editor flex-1 flex relative overflow-hidden">
        {/* Line Numbers */}
        {!isReading && editorSettings.showLineNumbers && !editorSettings.wordWrap && activeFile && !prose && (
          <div ref={gutterRef} aria-hidden className={`flex-shrink-0 border-r font-mono text-sm overflow-hidden ${theme === 'dark'
              ? 'bg-gray-900/50 border-gray-700/50 text-gray-500'
              : 'bg-gray-50 border-gray-200 text-gray-400'
            }`} style={{ fontSize: `${editorSettings.fontSize}px`, lineHeight: '1.5' }}>
            <div className="p-4 pr-2 text-right select-none" style={{ paddingLeft: '1rem' }}>
              {activeFile.content.split('\n').map((_, index) => (
                <div key={index} className={`${editorSettings.highlightActiveLine && cursorPosition.line === index + 1 ? 'text-blue-500 font-bold' : ''}`}>
                  {index + 1}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Editor */}
        {activeFile && prose ? (
          <RichNoteEditor key={activeFile.id} content={activeFile.content} editable={!isReading}
            wordWrap={editorSettings.wordWrap}
            style={{ fontSize: editorSettings.fontSize, fontFamily: editorSettings.fontFamily === 'auto' ? 'inherit' : editorSettings.fontFamily }}
            onEditor={setRichEditor} onUpdate={updateFileContent} onFocus={() => setReading(false)} />
        ) : isReading && activeFile ? (
          <pre className="stiya-notes__reading">{activeFile.content}</pre>
        ) : activeFile ? (
          <textarea
            key={activeFile.id}
            ref={textareaRef}
            aria-label="Note editor"
            onFocus={() => setReading(false)}
            onScroll={event => { if (gutterRef.current) gutterRef.current.scrollTop = event.currentTarget.scrollTop; }}
            value={activeFile.content}
            onChange={(e) => {
              updateFileContent(e.target.value);
              handleCursorChange();
            }}
            onSelect={handleCursorChange}
            className={getSyntaxHighlight()}
            style={{
              fontSize: `${editorSettings.fontSize}px`,
              fontFamily: editorSettings.fontFamily === 'auto' ? "'JetBrains Mono', 'Fira Code', monospace" : editorSettings.fontFamily,
              whiteSpace: editorSettings.wordWrap ? 'pre-wrap' : 'pre',
              tabSize: editorSettings.tabSize,
              lineHeight: '1.5'
            }}
            placeholder="Start typing."
            spellCheck={false}
            data-wrap={editorSettings.wordWrap}
            wrap={editorSettings.wordWrap ? 'soft' : 'off'}
          />
        ) : (
          <div className="stiya-notes__empty">
            <div className="stiya-notes__empty-content">
              <span className="stiya-notes__empty-icon"><NotepadIcon size={27} aria-hidden /></span>
              <h3 ref={closedNoteHeading} tabIndex={-1}>No note open</h3>
              <p>{availableFiles.length ? 'Choose a note from the library or start a new one.' : 'Create a note or import a text file to get started.'}</p>
              <div className="stiya-notes__empty-actions">
                <button type="button" className="stiya-notes__empty-primary" onClick={() => createNewFile()}><PlusIcon size={17} aria-hidden /> New note</button>
                <button type="button" onClick={openFile}><FolderOpenIcon size={17} aria-hidden /> Open file</button>
              </div>
            </div>
          </div>
        )}

        {/* Mini Map */}
        {!isReading && editorSettings.showMiniMap && activeFile && !prose && (
          <div className={`hidden lg:block w-20 flex-shrink-0 border-l overflow-hidden ${theme === 'dark' ? 'bg-gray-900/30 border-gray-700/50' : 'bg-gray-50 border-gray-200'
            }`}>
            <div className="p-2 text-xs opacity-50 whitespace-pre font-mono" style={{ fontSize: '2px', lineHeight: '3px' }}>
              {getMiniMapContent()}
            </div>
          </div>
        )}
      </div>

      </div>

      {/* Status Bar */}
      {activeFile && <footer className={`stiya-notes__status border-t px-3 py-2 flex items-center justify-between text-xs backdrop-blur-xl ${theme === 'dark'
          ? 'bg-gray-900/95 border-gray-700/50 text-gray-400'
          : 'bg-white/95 border-gray-200/50 text-gray-600'
        }`}>
        <div className="flex items-center space-x-6">
          {activeFile && (
            <>
              <div className="flex items-center space-x-2">
                {getFileIcon(activeFile.fileType, 16)}
                <span className="font-medium">{activeFile.fileType.toUpperCase()}</span>
              </div>

              <span role="status" className="whitespace-nowrap">{storageError ? 'Could not save locally' : 'Saved on this device'}</span>
            </>
          )}
        </div>

        <div className="flex items-center space-x-6">
          <div className="hidden sm:block">
            <span className="text-gray-500">Words:</span> {activeFile?.wordCount || 0}
          </div>
          <div className="stiya-notes__secondary-stat">
            <span className="text-gray-500">Chars:</span> {activeFile?.charCount || 0}
          </div>
          {!isReading && !prose && <div>
            <span className="text-gray-500">Ln:</span> {cursorPosition.line}, <span className="text-gray-500">Col:</span> {cursorPosition.column}
          </div>}

          {!isReading && undoStack.length > 0 && (
            <div className="stiya-notes__secondary-stat">
              <span className="text-gray-500">Undo:</span> {undoStack.length}
            </div>
          )}
        </div>
      </footer>}
          </div>
        </div>
      </div>

      {/* Keyboard Shortcuts Modal */}
      {showShortcuts && (
        <div className="absolute inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
          <div className={`max-w-2xl w-full rounded-2xl shadow-2xl ${theme === 'dark' ? 'bg-gray-800' : 'bg-white'
            }`}>
            <div className="flex items-center justify-between p-6 border-b border-gray-700">
              <div className="flex items-center space-x-3">
                <KeyboardIcon size={24} weight="bold" className="text-blue-500" />
                <h3 className="text-xl font-bold">Keyboard Shortcuts</h3>
              </div>
              <button
                onClick={() => setShowShortcuts(false)}
                className="p-2 rounded-lg hover:bg-gray-700 transition-colors"
              >
                <XIcon size={20} weight="bold" />
              </button>
            </div>

            <div className="p-6 max-h-96 overflow-y-auto">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { keys: 'Ctrl + N', description: 'New File' },
                  { keys: 'Ctrl + O', description: 'Open File' },
                  { keys: 'Ctrl + S', description: 'Export note' },
                  { keys: 'Ctrl + F', description: 'Find' },
                  { keys: 'Ctrl + H', description: 'Find & Replace' },
                  { keys: 'Ctrl + Z', description: 'Undo' },
                  { keys: 'Ctrl + Y', description: 'Redo' },
                  { keys: 'Ctrl + A', description: 'Select All' },
                  { keys: 'Ctrl + C', description: 'Copy' },
                  { keys: 'Ctrl + X', description: 'Cut' },
                  { keys: 'Ctrl + V', description: 'Paste' },
                  { keys: 'Escape', description: 'Close Panels' },
                ].map((shortcut, index) => (
                  <div key={index} className="flex items-center justify-between p-3 rounded-xl bg-gray-50 dark:bg-gray-700/50">
                    <span className="text-sm">{shortcut.description}</span>
                    <kbd className="px-3 py-1 bg-gray-200 dark:bg-gray-600 rounded-lg text-xs font-mono font-bold">
                      {shortcut.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Context Menu for File Tabs */}
      {contextMenu && (() => {
        const note = files.find(file => file.id === contextMenu.fileId);
        if (!note) return null;
        const actions = [
          { label: 'Export', run: () => saveFile(note) },
          { label: 'Duplicate', run: () => duplicate(note) },
          { label: 'Rename', run: () => setRenaming({ id: note.id, name: note.name }) },
          { label: 'Organize', run: () => openOrganization(note) },
          { label: note.isFavorite ? 'Remove from favorites' : 'Add to favorites', run: () => toggleFavorite(note.id) },
          { label: 'Move to Deleted', run: () => moveToDeleted(note.id) },
        ];
        return <>
          <div className="absolute inset-0 z-40" onClick={() => setContextMenu(null)} />
          <div className="stiya-notes__menu" style={{ left: contextMenu.x, top: contextMenu.y }}>
            {actions.map(action => <button key={action.label} type="button" onClick={() => { setContextMenu(null); action.run(); }}>{action.label}</button>)}
          </div>
        </>;
      })()}
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.md,.json,.js,.css,.html,.py,.xml,.yaml,.yml,.sql,.ts,.tsx,.jsx"
        onChange={handleFileOpen}
        className="hidden"
      />
    </div>
  );
};

export default NotepadApp;