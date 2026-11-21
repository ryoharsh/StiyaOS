import { useEffect, useState } from 'react';
import { useStiyaSettings } from '../../store/useStiyaSettings';
import { readCustomWallpaper, wallpapers } from './wallpapers';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

export function DesktopBackground({ target = 'desktop' }: { target?: 'desktop' | 'lock' }) {
  const preferences = useStiyaSettings(state => state.preferences);
  const systemReducedMotion = useReducedMotion();
  const duration = preferences.reducedMotion || systemReducedMotion ? 0 : .4;
  const wallpaper = target === 'lock' ? preferences.lockWallpaper : preferences.wallpaper;
  const wallpaperFit = target === 'lock' ? preferences.lockWallpaperFit : preferences.wallpaperFit;
  const wallpaperColor = target === 'lock' ? preferences.lockWallpaperColor : preferences.wallpaperColor;
  const revision = useStiyaSettings(state => state.wallpaperRevision);
  const [custom, setCustom] = useState<{ revision: number; url: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let url: string | undefined;
    void readCustomWallpaper(target).then(blob => {
      if (!blob || cancelled) return;
      url = URL.createObjectURL(blob);
      setCustom({ revision, url });
    }).catch(() => { /* The built-in image remains available. */ });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [revision, target]);

  const image = wallpaper === 'custom' ? (custom?.revision === revision ? custom.url : wallpapers[0].src)
    : wallpapers.find(item => item.id === wallpaper)?.src;
  return <div className="absolute inset-0" style={{ backgroundColor: wallpaperColor, transition: `background-color ${duration}s ease` }} aria-hidden="true">
    <AnimatePresence initial={false}>
      {image && <motion.img key={image} src={image} alt="" className="absolute inset-0 w-full h-full" style={{ objectFit: wallpaperFit }} draggable={false}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration }} />}
    </AnimatePresence>
  </div>;
}
