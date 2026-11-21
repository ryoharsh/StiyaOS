export const defaultProfileAvatar = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><rect width="256" height="256" rx="128" fill="#e9e9ee"/><circle cx="128" cy="95" r="43" fill="#858594"/><path d="M42 238a86 86 0 0 1 172 0" fill="#858594"/></svg>');

export function profileAccountKey(auth: { email?: string; username?: string } | null) {
  const email = auth?.email?.trim().toLowerCase();
  const username = auth?.username?.trim().toLowerCase();
  return email ? `email:${email}` : username ? `username:${username}` : null;
}

export function validProfileAvatar(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 384 * 1024
    && /^data:image\/(png|jpeg|webp);base64,[a-z\d+/]+=*$/i.test(value);
}

export async function readProfileAvatar(file: File) {
  if (!/^image\/(png|jpeg|webp|gif)$/i.test(file.type) || !file.size || file.size > 5 * 1024 * 1024) {
    throw new Error('Choose a PNG, JPEG, WebP, or GIF photo under 5 MB.');
  }
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); }
  catch { throw new Error('This photo could not be opened.'); }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not prepare this profile photo.');
    context.fillStyle = '#f4f4f5';
    context.fillRect(0, 0, 256, 256);
    const side = Math.min(bitmap.width, bitmap.height);
    context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256);
    const image = canvas.toDataURL('image/jpeg', .9);
    if (!validProfileAvatar(image)) throw new Error('Could not save this profile photo.');
    return image;
  } finally { bitmap.close(); }
}
