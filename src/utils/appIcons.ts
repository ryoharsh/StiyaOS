export const defaultAppIcon = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect x="4" y="4" width="88" height="88" rx="22" fill="#515867"/><g fill="none" stroke="#fff" stroke-width="4"><circle cx="48" cy="48" r="25"/><ellipse cx="48" cy="48" rx="11" ry="25"/><path d="M23 48h50M28 33h40M28 63h40"/></g></svg>');

export function websiteAppIcon(url: string) {
  try {
    const website = new URL(url);
    return website.protocol === 'https:' ? `${website.origin}/favicon.ico` : defaultAppIcon;
  } catch { return defaultAppIcon; }
}

export function isStoredAppIcon(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 128 * 1024
    && /^data:image\/(png|jpeg|webp);base64,[a-z\d+/]+=*$/i.test(value);
}

export async function readAppIcon(file: File) {
  if (!/^image\/(png|jpeg|webp|gif)$/i.test(file.type) || !file.size || file.size > 2 * 1024 * 1024) {
    throw new Error('Choose a PNG, JPEG, WebP, or GIF icon under 2 MB.');
  }
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); }
  catch { throw new Error('This image could not be opened.'); }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not prepare this app icon.');
    const scale = Math.min(128 / bitmap.width, 128 / bitmap.height);
    const width = bitmap.width * scale, height = bitmap.height * scale;
    context.drawImage(bitmap, (128 - width) / 2, (128 - height) / 2, width, height);
    const data = canvas.toDataURL('image/png');
    if (!isStoredAppIcon(data)) throw new Error('Could not save this app icon.');
    return data;
  } finally { bitmap.close(); }
}
