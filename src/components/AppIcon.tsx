import type { ImgHTMLAttributes } from 'react';
import { defaultAppIcon } from '../utils/appIcons';

export function AppIcon({ src, onError, ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  return <img {...props} src={src || defaultAppIcon} onError={event => {
    if (event.currentTarget.getAttribute('src') !== defaultAppIcon) event.currentTarget.src = defaultAppIcon;
    onError?.(event);
  }} />;
}
