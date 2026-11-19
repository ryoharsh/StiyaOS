import { useEffect, useState } from 'react';
import { useStiyaSettings } from '../../store/useStiyaSettings';
import { readCustomWallpaper, wallpapers } from './wallpapers';

export function DesktopBackground() {
  const { wallpaper, wallpaperFit, wallpaperColor } = useStiyaSettings(state => state.preferences);
  const revision = useStiyaSettings(state => state.wallpaperRevision);
  const [custom, setCustom] = useState<{ revision: number; url: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let url: string | undefined;
    void readCustomWallpaper().then(blob => {
      if (!blob || cancelled) return;
      url = URL.createObjectURL(blob);
      setCustom({ revision, url });
    }).catch(() => { /* The built-in image remains available. */ });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [revision]);

  const image = wallpaper === 'custom' ? (custom?.revision === revision ? custom.url : wallpapers[0].src)
    : wallpapers.find(item => item.id === wallpaper)?.src;
  return <div className="absolute inset-0" style={{ backgroundColor: wallpaperColor }} aria-hidden="true">
    {image && <img src={image} alt="" className="absolute inset-0 w-full h-full" style={{ objectFit: wallpaperFit }} draggable={false} />}
  </div>;
}
