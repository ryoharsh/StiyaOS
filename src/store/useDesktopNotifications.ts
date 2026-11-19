import { create } from 'zustand';
import { useStiyaSettings } from './useStiyaSettings';

export type DesktopNotice = {
  id: string;
  appId: 'clock' | 'chrome' | 'explorer';
  title: string;
  detail: string;
  createdAt: number;
  clockId?: string;
};

export const useDesktopNotifications = create<{
  items: DesktopNotice[];
  post: (notice: Omit<DesktopNotice, 'createdAt'>) => void;
  remove: (id: string) => void;
  clear: () => void;
}>(set => ({
  items: [],
  post: notice => {
    const { browserNotices, explorerNotices } = useStiyaSettings.getState().preferences;
    if (notice.appId === 'chrome' ? !browserNotices : notice.appId === 'explorer' && !explorerNotices) return;
    set(state => state.items.some(item => item.id === notice.id) ? state : {
      items: [{ ...notice, createdAt: Date.now() }, ...state.items].slice(0, 50),
    });
  },
  remove: id => set(state => ({ items: state.items.filter(item => item.id !== id) })),
  clear: () => set({ items: [] }),
}));
