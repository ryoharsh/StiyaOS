import { useEffect, useId, useRef, useState } from 'react';
import { CalendarBlankIcon, ChatCircleDotsIcon, MagnifyingGlassIcon, PaperPlaneRightIcon, PlusIcon, VideoCameraIcon } from '@phosphor-icons/react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useDesktopTheme } from '../../components/desktop/useDesktopTheme';
import { MediaHeader } from '../media/MediaUI';
import './chat.css';

type Message = { id: string; text: string; at: number };
type Conversation = { id: string; name: string; messages: Message[] };
type Meeting = { id: string; title: string; at: number; minutes: number; guests: string };
type ChatState = {
  conversations: Conversation[];
  meetings: Meeting[];
  addConversation: (name: string) => string;
  send: (id: string, text: string) => void;
  schedule: (meeting: Omit<Meeting, 'id'>) => void;
};

const useChat = create<ChatState>()(persist(set => ({
  conversations: [{ id: 'notes', name: 'Notes to self', messages: [] }],
  meetings: [],
  addConversation(name) {
    const id = crypto.randomUUID();
    set(state => ({ conversations: [{ id, name, messages: [] }, ...state.conversations] }));
    return id;
  },
  send(id, text) {
    const message = { id: crypto.randomUUID(), text, at: Date.now() };
    set(state => ({ conversations: state.conversations.map(chat =>
      chat.id === id ? { ...chat, messages: [...chat.messages, message] } : chat) }));
  },
  schedule(meeting) {
    set(state => ({ meetings: [...state.meetings, { ...meeting, id: crypto.randomUUID() }] }));
  },
}), { name: 'stiya-chat-preview' }));

const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const day = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

function Messages() {
  const { conversations, addConversation, send } = useChat();
  const [active, setActive] = useState(conversations[0]?.id);
  const [query, setQuery] = useState('');
  const [newChat, setNewChat] = useState(false);
  const [name, setName] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [showThread, setShowThread] = useState(false);
  const nameId = useId();
  const end = useRef<HTMLDivElement>(null);
  const selected = conversations.find(chat => chat.id === active);
  const draft = selected ? drafts[selected.id] ?? '' : '';
  const filtered = conversations.filter(chat => chat.name.toLowerCase().includes(query.trim().toLowerCase()));
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [selected, showThread]);

  return <div className="stiya-chat__messages" data-thread={showThread}>
    <aside className="stiya-chat__sidebar">
      <div className="stiya-chat__list-header">
        <h2>Conversations</h2>
        <button type="button" className="stiya-media__icon" aria-label="New conversation" aria-expanded={newChat} onClick={() => setNewChat(!newChat)}><PlusIcon size={18} /></button>
      </div>
      {newChat ? <form className="stiya-chat__new" onSubmit={event => {
        event.preventDefault();
        if (!name.trim()) return;
        setActive(addConversation(name.trim()));
        setName(''); setQuery(''); setNewChat(false); setShowThread(true);
      }}>
        <label htmlFor={nameId}>Conversation name</label>
        <input id={nameId} autoFocus className="stiya-media__field" value={name} maxLength={80} onChange={event => setName(event.target.value)} />
        <button className="stiya-media__button stiya-media__primary" disabled={!name.trim()}>Create conversation</button>
      </form> : <label className="stiya-chat__search stiya-media__search">
        <MagnifyingGlassIcon size={14} aria-hidden />
        <input className="stiya-media__field" aria-label="Search conversations" placeholder="Search conversations" value={query} onChange={event => setQuery(event.target.value)} />
      </label>}
      <div className="stiya-chat__list stiya-media__scroll">
        {filtered.map(chat => <button type="button" key={chat.id} className="stiya-chat__contact"
          aria-current={chat.id === active ? 'true' : undefined}
          onClick={() => { setActive(chat.id); setShowThread(true); }}>
          <span className="stiya-chat__avatar" aria-hidden>{chat.name.slice(0, 2).toUpperCase()}</span>
          <span><strong>{chat.name}</strong><small>{chat.messages.at(-1)?.text || 'No messages yet'}</small></span>
        </button>)}
        {!filtered.length && <p className="stiya-chat__muted">No matching conversations</p>}
      </div>
    </aside>
    {selected && <section className="stiya-chat__thread" aria-label={selected.name}>
      <header className="stiya-chat__thread-header">
        <button type="button" className="stiya-media__button stiya-chat__back" onClick={() => setShowThread(false)}>Chats</button>
        <span className="stiya-chat__avatar" aria-hidden>{selected.name.slice(0, 2).toUpperCase()}</span>
        <div><h2>{selected.name}</h2><small>Messages saved on this device</small></div>
      </header>
      <div className="stiya-chat__history stiya-media__scroll" role="log" aria-label="Messages">
        {selected.messages.length ? selected.messages.map(message => <div key={message.id} className="stiya-chat__message">
          <p>{message.text}</p><time dateTime={new Date(message.at).toISOString()}>{time.format(message.at)}</time>
        </div>) : <div className="stiya-media__empty">
          <ChatCircleDotsIcon size={30} aria-hidden /><h3>No messages yet</h3>
          <p>{selected.id === 'notes' ? 'Write a note to keep it here.' : 'Write the first message in this conversation.'}</p>
        </div>}
        <div ref={end} />
      </div>
      <form className="stiya-chat__composer" onSubmit={event => {
        event.preventDefault();
        if (!draft.trim()) return;
        send(selected.id, draft.trim());
        setDrafts(previous => ({ ...previous, [selected.id]: '' }));
      }}>
        <input className="stiya-media__field" aria-label="Message" placeholder="Write a message…" value={draft} maxLength={4000}
          onChange={event => {
            const value = event.currentTarget.value;
            setDrafts(previous => ({ ...previous, [selected.id]: value }));
          }} />
        <button className="stiya-media__button stiya-media__primary" disabled={!draft.trim()} aria-label="Send message"><PaperPlaneRightIcon size={17} aria-hidden />Send</button>
      </form>
    </section>}
  </div>;
}

function Meetings() {
  const { meetings, schedule } = useChat();
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  return <section className="stiya-media__scroll stiya-media__content stiya-chat__meetings">
    <div className="stiya-media__section-heading">
      <div><h2>Meetings</h2><p>Schedule and view meetings on this device.</p></div>
      {!creating && <button type="button" className="stiya-media__button stiya-media__primary" onClick={() => { setError(''); setCreating(true); }}><PlusIcon size={16} />New meeting</button>}
    </div>
    {creating && <form className="stiya-media__card stiya-chat__meeting-form" onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const title = String(data.get('title')).trim();
      const at = new Date(String(data.get('start'))).getTime();
      if (!title || !Number.isFinite(at) || at <= Date.now()) {
        setError('Enter a title and choose a start time in the future.');
        return;
      }
      schedule({ title, at, minutes: Number(data.get('duration')), guests: String(data.get('guests')).trim() });
      setCreating(false); setError('');
    }}>
      <h3>New meeting</h3>
      <label>Title<input className="stiya-media__field" name="title" autoFocus required maxLength={100} /></label>
      <div className="stiya-chat__meeting-time">
        <label>Start time<input className="stiya-media__field" type="datetime-local" name="start" required /></label>
        <label>Duration<select className="stiya-media__field" name="duration" defaultValue="30">
          {[15, 30, 45, 60, 90].map(minutes => <option key={minutes} value={minutes}>{minutes} min</option>)}
        </select></label>
      </div>
      <label>Guests (optional)<input className="stiya-media__field" name="guests" placeholder="Names or email addresses" maxLength={300} /></label>
      {error && <p role="alert">{error}</p>}
      <div className="stiya-media__actions">
        <button type="button" className="stiya-media__button" onClick={() => setCreating(false)}>Cancel</button>
        <button className="stiya-media__button stiya-media__primary">Create meeting</button>
      </div>
    </form>}
    {meetings.length ? [...meetings].sort((a, b) => a.at - b.at).map(meeting =>
      <article key={meeting.id} className="stiya-media__card stiya-chat__meeting">
        <span className="stiya-chat__avatar"><CalendarBlankIcon size={20} aria-hidden /></span>
        <div><h3>{meeting.title}</h3>
          <p><time dateTime={new Date(meeting.at).toISOString()}>{day.format(meeting.at)} · {time.format(meeting.at)}</time> · {meeting.minutes} min</p>
          {meeting.guests && <p>Guests: {meeting.guests}</p>}
        </div>
      </article>) : !creating && <div className="stiya-media__empty stiya-media__card">
        <VideoCameraIcon size={30} aria-hidden /><h3>No meetings scheduled</h3>
      </div>}
  </section>;
}

export default function ChatApp() {
  const [view, setView] = useState<'messages' | 'meetings'>('messages');
  const theme = useDesktopTheme();
  return <div className="stiya-media stiya-chat" data-theme={theme}>
    <MediaHeader title="Chat" icon={ChatCircleDotsIcon}>
      <nav className="stiya-media__nav" aria-label="Chat views">
        <button type="button" aria-current={view === 'messages' ? 'page' : undefined} onClick={() => setView('messages')}><ChatCircleDotsIcon size={16} />Messages</button>
        <button type="button" aria-current={view === 'meetings' ? 'page' : undefined} onClick={() => setView('meetings')}><VideoCameraIcon size={16} />Meetings</button>
      </nav>
    </MediaHeader>
    {view === 'messages' ? <Messages /> : <Meetings />}
  </div>;
}
