import { useEffect, useRef, type CSSProperties } from 'react';
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Markdown } from '@tiptap/markdown';
import {
  ListBulletsIcon, ListNumbersIcon, QuotesIcon, TextBolderIcon, TextHTwoIcon, TextItalicIcon,
} from '@phosphor-icons/react';

const extensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: { openOnClick: false },
    undoRedo: false,
  }),
  Markdown,
];

interface NoteEditorProps {
  content: string;
  editable: boolean;
  wordWrap: boolean;
  style: CSSProperties;
  onEditor: (editor: Editor | null) => void;
  onUpdate: (content: string) => void;
  onFocus: () => void;
}

export function RichNoteEditor({ content, editable, wordWrap, style, onEditor, onUpdate, onFocus }: NoteEditorProps) {
  const savedContent = useRef(content);
  const editor = useEditor({
    extensions,
    content,
    contentType: 'markdown',
    editable,
    immediatelyRender: false,
    editorProps: {
      attributes: { role: 'textbox', 'aria-label': 'Note editor', 'aria-multiline': 'true' },
    },
    onFocus: ({ editor }) => { if (editor.isEditable) onFocus(); },
    onUpdate: ({ editor }) => {
      const markdown = editor.isEmpty ? '' : editor.getMarkdown();
      savedContent.current = markdown;
      onUpdate(markdown);
    },
  });

  useEffect(() => {
    if (!editor) return;
    onEditor(editor);
    return () => onEditor(null);
  }, [editor, onEditor]);

  useEffect(() => {
    editor?.setEditable(editable, false);
  }, [editable, editor]);

  useEffect(() => {
    if (!editor || savedContent.current === content) return;
    savedContent.current = content;
    const position = editor.state.selection.from;
    editor.commands.setContent(content, { contentType: 'markdown', emitUpdate: false });
    const end = editor.state.doc.content.size;
    editor.commands.setTextSelection(Math.min(position, end));
  }, [content, editor]);

  return <EditorContent className="stiya-notes__rich" data-wrap={wordWrap} data-empty={editor?.isEmpty} style={style} editor={editor} />;
}

export function RichNoteTools({ editor }: { editor: Editor | null }) {
  const active = useEditorState({
    editor,
    selector: ({ editor }) => {
      const formats = ['bold', 'italic', 'heading', 'bulletList', 'orderedList', 'blockquote'];
      return formats.map(format => Boolean(editor?.isActive(format, format === 'heading' ? { level: 2 } : {})));
    },
  });
  const items = [
    { label: 'Bold', icon: TextBolderIcon, run: (editor: Editor) => editor.chain().focus().toggleBold().run() },
    { label: 'Italic', icon: TextItalicIcon, run: (editor: Editor) => editor.chain().focus().toggleItalic().run() },
    { label: 'Heading', icon: TextHTwoIcon, run: (editor: Editor) => editor.chain().focus().toggleHeading({ level: 2 }).run() },
    { label: 'Bullet list', icon: ListBulletsIcon, run: (editor: Editor) => editor.chain().focus().toggleBulletList().run() },
    { label: 'Numbered list', icon: ListNumbersIcon, run: (editor: Editor) => editor.chain().focus().toggleOrderedList().run() },
    { label: 'Quote', icon: QuotesIcon, run: (editor: Editor) => editor.chain().focus().toggleBlockquote().run() },
  ];

  return items.map(({ label, icon: Icon, run }, index) => (
    <button key={label} type="button" className="stiya-notes__action" title={label} aria-label={label}
      disabled={!editor} aria-pressed={active?.[index] ?? false}
      onMouseDown={event => event.preventDefault()} onClick={() => { if (editor) run(editor); }}>
      <Icon size={17} aria-hidden />
    </button>
  ));
}
