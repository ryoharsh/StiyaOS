import localforage from 'localforage';
import MOUNTAINS from '../../assets/backgrounds/bg3.jpg';
import STUDIO from '../../assets/backgrounds/bg1.png';
import LANDSCAPE from '../../assets/backgrounds/bg2.png';

export const wallpapers = [
  { id: 'mountains', name: 'Mountain lake', src: MOUNTAINS },
  { id: 'studio', name: 'Stiya wallpaper 1', src: STUDIO },
  { id: 'landscape', name: 'Stiya wallpaper 2', src: LANDSCAPE },
] as const;

const storage = localforage.createInstance({ name: 'stiya-personalization' });
export const maxWallpaperBytes = 12 * 1024 * 1024;

export const readCustomWallpaper = (target: 'desktop' | 'lock' = 'desktop') => storage.getItem<Blob>(target === 'lock' ? 'lockWallpaper' : 'wallpaper');

export async function saveCustomWallpaper(file: File, target: 'desktop' | 'lock' = 'desktop') {
  if (!/^image\/(png|jpeg|webp|gif|avif|bmp)$/i.test(file.type)) throw new Error('Choose a PNG, JPEG, WebP, GIF, AVIF, or BMP image.');
  if (!file.size || file.size > maxWallpaperBytes) throw new Error('Choose an image under 12 MB.');
  try {
    const bitmap = await createImageBitmap(file);
    bitmap.close();
  } catch {
    throw new Error('This image could not be opened.');
  }
  await storage.setItem(target === 'lock' ? 'lockWallpaper' : 'wallpaper', new Blob([file], { type: file.type }));
}
