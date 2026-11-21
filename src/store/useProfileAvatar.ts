import { create } from 'zustand';
import { useSetupStore } from './useSetupStore';
import { defaultProfileAvatar, profileAccountKey, validProfileAvatar } from '../utils/profileAvatar';

const storageKey = 'stiya.account-avatars.v1';
type Avatars = Record<string, string | null>;

export function normalizeAvatars(value: unknown): Avatars {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([key, image]) =>
    /^(email|username):.{1,254}$/.test(key) && (image === null || validProfileAvatar(image))));
}

function readAvatars() {
  try { return normalizeAvatars(JSON.parse(localStorage.getItem(storageKey) || '{}')); }
  catch { return {}; }
}

export const useProfileAvatars = create<{
  avatars: Avatars;
  setAvatar: (account: string, image: string | null) => void;
}>(set => ({
  avatars: readAvatars(),
  setAvatar: (account, image) => {
    if (!/^(email|username):.{1,254}$/.test(account) || image !== null && !validProfileAvatar(image)) {
      throw new Error('Choose a valid profile photo for your account.');
    }
    set(state => {
      const avatars = { ...state.avatars, [account]: image };
      localStorage.setItem(storageKey, JSON.stringify(avatars));
      return { avatars };
    });
  },
}));

export function useAccountAvatar() {
  const auth = useSetupStore(state => state.wizardData.auth);
  const key = profileAccountKey(auth);
  const custom = useProfileAvatars(state => key ? state.avatars[key] : undefined);
  return custom === null ? defaultProfileAvatar : custom || auth?.avatar || defaultProfileAvatar;
}
