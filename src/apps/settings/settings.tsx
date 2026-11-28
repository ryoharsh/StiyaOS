import { AppIcon } from '../../components/AppIcon';
import { isValidElement, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AppWindowIcon, BellIcon, ClockIcon, DesktopIcon, GearIcon, ImageIcon, InfoIcon, MagnifyingGlassIcon,
  MonitorIcon, SquaresFourIcon, UploadSimpleIcon, UserCircleIcon, WifiHighIcon,
} from '@phosphor-icons/react';
import { version } from '../../../package.json';
import { useAppManager } from '../../context/useAppManager';
import { useSetupStore } from '../../store/useSetupStore';
import { accents, useStiyaSettings, type StiyaPreferences } from '../../store/useStiyaSettings';
import { useDesktopTheme } from '../../components/desktop/useDesktopTheme';
import { saveCustomWallpaper, wallpapers } from '../../components/desktop/wallpapers';
import { logoutUser } from '../../services/authService';
import type { NetworkStatus } from '../../types';
import { MediaHeader, MediaToast } from '../media/MediaUI';
import { settingsSections, type SettingsSection } from './settingsSections';
import './settings.css';
import { LockMethods } from './LockMethods';
import { FlightSwitch, LinuxTool } from '../../components/LinuxControls';
import { ProfileAvatar } from '../../components/ProfileAvatar';
import { useAccountAvatar, useProfileAvatars } from '../../store/useProfileAvatar';
import { defaultProfileAvatar, profileAccountKey, readProfileAvatar } from '../../utils/profileAvatar';

const icons = {
  personalization: ImageIcon, desktop: DesktopIcon, taskbar: SquaresFourIcon, windows: AppWindowIcon,
  display: MonitorIcon, time: ClockIcon, notifications: BellIcon, network: WifiHighIcon, account: UserCircleIcon, about: InfoIcon,
};

type ToggleKey = { [Key in keyof StiyaPreferences]: StiyaPreferences[Key] extends boolean ? Key : never }[keyof StiyaPreferences];

function Group({ title, children }: { title: string; children: ReactNode }) {
  return <section className="stiya-settings__group"><h3>{title}</h3>{children}</section>;
}

function Toggle({ name, label, description }: { name: ToggleKey; label: string; description?: string }) {
  const checked = useStiyaSettings(state => state.preferences[name]);
  return <label className="stiya-settings__row">
    <span><strong>{label}</strong>{description && <small>{description}</small>}</span>
    <input type="checkbox" role="switch" aria-label={label} checked={checked}
      onChange={event => useStiyaSettings.getState().update(name, event.target.checked)} />
  </label>;
}

function Options<K extends keyof StiyaPreferences>({ name, label, options }: {
  name: K; label: string; options: readonly { value: StiyaPreferences[K] & string; label: string }[];
}) {
  const value = useStiyaSettings(state => state.preferences[name]);
  return <label className="stiya-settings__row">
    <strong>{label}</strong>
    <select className="stiya-media__field" aria-label={label} value={String(value)}
      onChange={event => {
        const choice = options.find(option => option.value === event.target.value);
        if (choice) useStiyaSettings.getState().update(name, choice.value);
      }}>
      {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  </label>;
}

function Personalization() {
  const { accent, wallpaper, wallpaperColor, lockWallpaper, lockWallpaperColor } = useStiyaSettings(state => state.preferences);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const lockInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { update, activateCustomWallpaper } = useStiyaSettings.getState();

  return <>
    <Group title="Appearance">
      <Options name="theme" label="Desktop theme" options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'Match this device' }]} />
      <div className="stiya-settings__row">
        <strong>Accent color</strong>
        <div className="stiya-settings__swatches" role="group" aria-label="Accent colors">
          {accents.map(item => <button type="button" key={item.value} title={item.label} aria-label={item.label}
            aria-pressed={accent === item.value} style={{ backgroundColor: item.value }} onClick={() => update('accent', item.value)} />)}
        </div>
      </div>
    </Group>
    <Group title="Desktop background">
      <div className="stiya-settings__wallpapers">
        {wallpapers.map(item => <button type="button" aria-pressed={wallpaper === item.id} key={item.id} onClick={() => update('wallpaper', item.id)}>
          <img src={item.src} alt="" /><span>{item.name}</span>
        </button>)}
      </div>
      <div className="stiya-settings__row">
        <span><strong>Solid color</strong><small>Choose a color for the desktop background.</small></span>
        <input type="color" aria-label="Desktop background color" value={wallpaperColor} onChange={event => {
          update('wallpaperColor', event.target.value);
          update('wallpaper', 'solid');
        }} />
        <button type="button" className="stiya-media__button" aria-pressed={wallpaper === 'solid'} onClick={() => update('wallpaper', 'solid')}>Use color</button>
      </div>
      <div className="stiya-settings__row">
        <span><strong>Custom wallpaper</strong><small>{wallpaper === 'custom' ? 'Custom image is selected.' : 'Select an image from this device.'}</small></span>
        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp" hidden ref={inputRef} onChange={async event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (!file) return;
          setWorking(true);
          setError('');
          try {
            await saveCustomWallpaper(file);
            activateCustomWallpaper();
          } catch (failure) {
            setError(failure instanceof Error ? failure.message : 'Could not save this wallpaper.');
          } finally {
            setWorking(false);
          }
        }} />
        <button type="button" className="stiya-media__button" disabled={working} onClick={() => inputRef.current?.click()}>
          <UploadSimpleIcon size={16} aria-hidden />{working ? 'Saving…' : 'Choose image'}
        </button>
      </div>
      {error && <p className="stiya-settings__error" role="alert">{error}</p>}
      <Options name="wallpaperFit" label="Picture fit" options={[{ value: 'cover', label: 'Fill' }, { value: 'contain', label: 'Fit' }, { value: 'fill', label: 'Stretch' }]} />
    </Group>
    <Group title="Lock screen background">
      <div className="stiya-settings__wallpapers">
        {wallpapers.map(item => <button type="button" aria-pressed={lockWallpaper === item.id} key={item.id} onClick={() => update('lockWallpaper', item.id)}>
          <img src={item.src} alt="" /><span>{item.name}</span>
        </button>)}
      </div>
      <div className="stiya-settings__row">
        <span><strong>Solid color</strong><small>Choose a color for the lock screen background.</small></span>
        <input type="color" aria-label="Lock screen background color" value={lockWallpaperColor} onChange={event => {
          update('lockWallpaperColor', event.target.value);
          update('lockWallpaper', 'solid');
        }} />
        <button type="button" className="stiya-media__button" aria-pressed={lockWallpaper === 'solid'} onClick={() => update('lockWallpaper', 'solid')}>Use color</button>
      </div>
      <div className="stiya-settings__row">
        <span><strong>Custom wallpaper</strong><small>{lockWallpaper === 'custom' ? 'Custom image is selected.' : 'Select an image from this device.'}</small></span>
        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp" hidden ref={lockInputRef} onChange={async event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (!file) return;
          setWorking(true);
          setError('');
          try {
            await saveCustomWallpaper(file, 'lock');
            activateCustomWallpaper('lock');
          } catch (failure) {
            setError(failure instanceof Error ? failure.message : 'Could not save this wallpaper.');
          } finally {
            setWorking(false);
          }
        }} />
        <button type="button" className="stiya-media__button" disabled={working} onClick={() => lockInputRef.current?.click()}>
          <UploadSimpleIcon size={16} aria-hidden />{working ? 'Saving…' : 'Choose image'}
        </button>
      </div>
      {error && <p className="stiya-settings__error" role="alert">{error}</p>}
      <Options name="lockWallpaperFit" label="Lock screen picture fit" options={[{ value: 'cover', label: 'Fill' }, { value: 'contain', label: 'Fit' }, { value: 'fill', label: 'Stretch' }]} />
      <Toggle name="lockClock" label="Lock screen clock" />
      <Toggle name="lockDate" label="Lock screen date" />
    </Group>
  </>;
}

function TaskbarSettings() {
  const { allApps, defaultPinnedApps } = useAppManager();
  const saved = useStiyaSettings(state => state.preferences.pinnedApps);
  const pinned = saved ?? defaultPinnedApps;
  const apps = Object.values(allApps).filter(app => pinned.includes(app.id) || isValidElement(app.component)).sort((a, b) => a.name.localeCompare(b.name));

  return <>
    <Group title="Layout">
      <Options name="taskbarAlignment" label="Taskbar alignment" options={[{ value: 'center', label: 'Centered' }, { value: 'left', label: 'Left' }]} />
      <Toggle name="taskbarTranslucent" label="Translucent taskbar" />
      <Toggle name="taskbarPreviews" label="Window thumbnails" description="Show a thumbnail when you hover over a running app." />
      <Toggle name="taskbarAssistant" label="StiyaAI shortcut" />
      <Toggle name="taskbarDate" label="Date in the taskbar" />
      <Toggle name="taskbarBattery" label="Battery percentage" description="Applies when this device reports battery status." />
    </Group>
    <Group title="Pinned apps">
      <ul className="stiya-settings__pins">
        {apps.map(app => {
          const selected = pinned.includes(app.id);
          return <li key={app.id}><button type="button" aria-label={'Pin ' + app.name} aria-pressed={selected}
            onClick={() => {
              const store = useStiyaSettings.getState();
              const current = store.preferences.pinnedApps ?? defaultPinnedApps;
              store.update('pinnedApps', current.includes(app.id) ? current.filter(id => id !== app.id) : [...current, app.id]);
            }}><AppIcon src={app.icon} alt="" /><span>{app.name}</span></button></li>;
        })}
      </ul>
    </Group>
  </>;
}

function DisplaySettings() {
  const brightness = useStiyaSettings(state => state.preferences.brightness);
  return <>
    {window.linuxSettings && <Group title="Screen resolution"><LinuxTool tool="display" label="Change display mode" /></Group>}
    <Group title="Brightness">
      <label className="stiya-settings__row"><span><strong>Stiya display dimming</strong><small>Changes brightness inside the Stiya desktop.</small></span>
        <input type="range" min={0} max={100} value={brightness} aria-label="Stiya display dimming"
          onChange={event => useStiyaSettings.getState().update('brightness', Number(event.target.value))} />
        <output>{brightness}%</output>
      </label>
    </Group>
    <Group title="Accessibility"><Toggle name="reducedMotion" label="Reduce motion" description="Shorten animations for desktop windows and panels." /></Group>
  </>;
}

function NetworkSettings() {
  const { openWifi } = useAppManager();
  const [status, setStatus] = useState<NetworkStatus | null>(null);
  const [online, setOnline] = useState(() => navigator.onLine);
  const canManage = Boolean(window.networkAPI?.getStatus);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      setOnline(navigator.onLine);
      void window.networkAPI?.getStatus().then(value => { if (active) setStatus(value); }).catch(() => {});
    };
    refresh();
    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);
    const interval = canManage ? window.setInterval(refresh, 5000) : undefined;
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', refresh);
    };
  }, [canManage]);

  return <Group title="Connection">
    {window.linuxSettings && <div className="stiya-settings__row flex-wrap">
      <LinuxTool tool="connections" label="Manage Wi-Fi and Ethernet" />
      <LinuxTool tool="bluetooth" label="Pair Bluetooth devices" />
      <FlightSwitch />
    </div>}
    <div className="stiya-settings__row"><strong>Network availability</strong><span>{online ? 'Online' : 'Offline'}</span></div>
    {status && <div className="stiya-settings__row"><strong>Connection type</strong><span>{status.wifiConnected ? status.activeSsid || 'Wi-Fi' : status.ethernetConnected ? 'Ethernet' : 'Disconnected'}</span></div>}
    {canManage && <div className="stiya-settings__row"><strong>Wireless networks</strong><button type="button" className="stiya-media__button" onClick={openWifi}>Open Wi-Fi controls</button></div>}
  </Group>;
}

function AccountSettings({ notify }: { notify: (type: 'success' | 'error', message: string) => void }) {
  const { auth, pcName, localProfile } = useSetupStore(state => state.wizardData);
  const navigate = useNavigate();
  const [submitted, setSubmitted] = useState(false);
  const [confirmSignout, setConfirmSignout] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const name = draft ?? pcName;
  const deviceNameId = useId();
  const photoInput = useRef<HTMLInputElement>(null);
  const [photoWorking, setPhotoWorking] = useState(false);
  const avatar = useAccountAvatar();

  async function changePhoto(file: File) {
    const account = profileAccountKey(auth);
    if (!account) return;
    setPhotoWorking(true);
    try {
      const photo = await readProfileAvatar(file);
      if (profileAccountKey(useSetupStore.getState().wizardData.auth) !== account) throw new Error('Sign in to the same account before saving this photo.');
      useProfileAvatars.getState().setAvatar(account, photo);
      notify('success', 'Profile photo saved.');
    } catch (error) {
      notify('error', error instanceof Error ? error.message : 'Could not save your profile photo.');
    } finally { setPhotoWorking(false); }
  }

  async function signOut() {
    setSubmitted(true);
    try {
      const result = await logoutUser();
      if (!result.success) throw new Error(result.error || 'Could not sign out.');
      useSetupStore.getState().setWizardData({ auth: null });
      navigate('/signIn');
    } catch (error) {
      notify('error', error instanceof Error ? error.message : 'Could not sign out.');
    } finally {
      setSubmitted(false);
    }
  }

  return <>
    <Group title="Device">
      <form className="stiya-settings__row" onSubmit={event => {
        event.preventDefault();
        if (!name.trim()) return;
        useSetupStore.getState().setWizardData({ pcName: name.trim() });
        setDraft(null);
        notify('success', 'Device name saved.');
      }}>
        <label htmlFor={deviceNameId}><strong>Device name</strong></label>
        <input id={deviceNameId} className="stiya-media__field" value={name} maxLength={32} required onChange={event => setDraft(event.target.value)} />
        <button type="submit" className="stiya-media__button" disabled={!name.trim() || name.trim() === pcName}>Save</button>
      </form>
    </Group>
    <Group title="Stiya account">
      {auth ? <>
        <div className="stiya-settings__row stiya-settings__profile">
          <ProfileAvatar className="stiya-settings__avatar" width={64} height={64} alt={`${auth.name || auth.username}'s profile photo`} />
          <div className="stiya-settings__profile-info"><strong>{auth.name || auth.username}</strong><small>{auth.email}</small></div>
          <input ref={photoInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden disabled={photoWorking} onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file) void changePhoto(file);
          }} />
          <button type="button" className="stiya-media__button" disabled={photoWorking} onClick={() => photoInput.current?.click()}>{photoWorking ? 'Saving photo…' : 'Change photo'}</button>
          <button type="button" className="stiya-media__button" disabled={photoWorking || avatar === defaultProfileAvatar} onClick={() => {
            const account = profileAccountKey(auth);
            if (!account) return;
            try { useProfileAvatars.getState().setAvatar(account, null); notify('success', 'Profile photo removed.'); }
            catch { notify('error', 'Could not remove your profile photo.'); }
          }}>Remove photo</button>
        </div>
        <div className="stiya-settings__row"><strong>Password recovery</strong><button type="button" className="stiya-media__button" onClick={() => navigate('/forgotPassword')}>Open recovery</button></div>
        <div className="stiya-settings__row">
          <strong>{confirmSignout ? 'Sign out of this account?' : 'Session'}</strong>
          {confirmSignout && <button type="button" className="stiya-media__button" disabled={submitted} onClick={() => setConfirmSignout(false)}>Cancel</button>}
          <button type="button" className="stiya-media__button" disabled={submitted} onClick={() => confirmSignout ? void signOut() : setConfirmSignout(true)}>
            {submitted ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      </> : <div className="stiya-settings__row"><strong>{localProfile ? 'Local profile' : 'Guest session'}</strong><button type="button" className="stiya-media__button" onClick={() => navigate('/signIn')}>{localProfile ? 'Connect Stiya account' : 'Sign in'}</button></div>}
    </Group>
    <Group title="Lock screen sign-in"><LockMethods /></Group>
  </>;
}

function AboutSettings() {
  const pcName = useSetupStore(state => state.wizardData.pcName);
  const electron = navigator.userAgent.match(/Electron\/([\d.]+)/)?.[1];
  return <Group title="About this desktop">
    {[
      ['Product', 'StiyaOS'], ['App version', version], ['Device name', pcName || 'Unnamed device'],
      ['Runtime', electron ? 'Electron ' + electron : 'Web browser'],
      ['Language', navigator.language], ['Logical CPU cores', navigator.hardwareConcurrency?.toString() || 'Unavailable'],
    ].map(([label, value]) => <div className="stiya-settings__row" key={label}><strong>{label}</strong><span>{value}</span></div>)}
  </Group>;
}

export default function Settings({ initialSection = 'personalization' }: { initialSection?: SettingsSection }) {
  const [section, setSection] = useState(initialSection);
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState<{ type: 'error' | 'success'; message: string } | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const saved = useStiyaSettings(state => state.saved);
  const theme = useDesktopTheme();
  const current = settingsSections.find(item => item.id === section)!;
  const term = query.trim().toLowerCase();
  const visibleSections = settingsSections.filter(item => term.split(/\s+/).every(word => (item.name + ' ' + item.terms).toLowerCase().includes(word)));

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const pages: Record<SettingsSection, ReactNode> = {
    personalization: <Personalization />,
    desktop: <Group title="Desktop items">
      <Toggle name="desktopIcons" label="Desktop shortcuts" />
      <Options name="desktopIconSize" label="Desktop icon size" options={[{ value: 'small', label: 'Small' }, { value: 'standard', label: 'Standard' }, { value: 'large', label: 'Large' }]} />
      <Toggle name="desktopClock" label="Desktop clock" />
      <Toggle name="desktopDate" label="Desktop date" />
      <Toggle name="desktopLabel" label="Name on the desktop" />
    </Group>,
    taskbar: <TaskbarSettings />,
    windows: <Group title="Window behavior">
      <Toggle name="snapWindows" label="Snap windows" description="Arrange a window by dragging its title bar to a desktop edge." />
      <Toggle name="rememberWindows" label="Remember window placement" description="Restore each app’s last floating size and position when it opens." />
    </Group>,
    display: <DisplaySettings />,
    time: <Group title="Clock display">
      <Toggle name="clock24Hours" label="24-hour clock" description="Applies to the taskbar, desktop, and Clock app." />
      <div className="stiya-settings__row"><strong>Device time zone</strong><span>{Intl.DateTimeFormat().resolvedOptions().timeZone}</span></div>
    </Group>,
    notifications: <>
      <Group title="Login"><Toggle name="loginGreeting" label="Welcome voice on login" description="Say welcome with your name after unlocking." /></Group>
      <Group title="Clock">
        <Toggle name="clockBanners" label="Alarm and timer banners" description="Show an alert on the desktop when an alarm or timer finishes." />
        <Toggle name="clockSounds" label="Alarm and timer sounds" />
      </Group>
      <Group title="Downloads">
        <Toggle name="browserNotices" label="Browser download notifications" />
        <Toggle name="explorerNotices" label="File Explorer download notifications" />
      </Group>
    </>,
    network: <NetworkSettings />,
    account: <AccountSettings notify={(type, message) => setNotice({ type, message })} />,
    about: <AboutSettings />,
  };

  return <div className="stiya-media stiya-settings" role="region" aria-label="Stiya Settings" data-theme={theme}>
    <MediaHeader title="Settings" icon={GearIcon}
      actions={<label className="stiya-media__search stiya-settings__search"><MagnifyingGlassIcon size={16} aria-hidden />
        <input className="stiya-media__field" type="search" aria-label="Search settings" placeholder="Search settings" value={query}
          onChange={event => setQuery(event.target.value)}
          onKeyDown={event => { if (event.key === 'Enter' && term && visibleSections[0]) { setSection(visibleSections[0].id); setQuery(''); } }} />
      </label>} />
    <div className="stiya-settings__layout">
      <nav className="stiya-settings__nav stiya-media__scroll" aria-label="Settings sections">
        {visibleSections.map(item => {
          const Icon = icons[item.id];
          return <button type="button" key={item.id} aria-current={section === item.id ? 'page' : undefined} onClick={() => { setSection(item.id); setQuery(''); }}>
            <Icon size={17} aria-hidden />{item.name}
          </button>;
        })}
        {visibleSections.length === 0 && <span>No matching settings</span>}
      </nav>
      <main className="stiya-settings__main stiya-media__scroll" key={section}>
        <h2>{current.name}</h2>
        {!saved && <p className="stiya-settings__error" role="alert">Stiya could not save preferences on this device.</p>}
        {pages[section]}
        {section === 'about' && <Group title="Preferences">
          <div className="stiya-settings__row">
            <span><strong>Reset customization</strong><small>Restore the default desktop, taskbar, window, and notification preferences.</small></span>
            {resetOpen && <button type="button" className="stiya-media__button" onClick={() => setResetOpen(false)}>Cancel</button>}
            <button type="button" className="stiya-media__button" onClick={() => {
              if (!resetOpen) { setResetOpen(true); return; }
              useStiyaSettings.getState().reset();
              setResetOpen(false);
              setNotice({ type: 'success', message: 'Default preferences restored.' });
            }}>{resetOpen ? 'Restore defaults' : 'Reset'}</button>
          </div>
        </Group>}
      </main>
    </div>
    {notice && <MediaToast notice={notice} dismiss={() => setNotice(null)} />}
  </div>;
}
