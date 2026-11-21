import type { ImgHTMLAttributes } from 'react';
import { useAccountAvatar } from '../store/useProfileAvatar';
import { defaultProfileAvatar } from '../utils/profileAvatar';

export function ProfileAvatar({ alt = 'Profile photo', onError, ...props }: Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'>) {
  const src = useAccountAvatar();
  return <img {...props} src={src} alt={alt} onError={event => {
    if (event.currentTarget.getAttribute('src') !== defaultProfileAvatar) event.currentTarget.src = defaultProfileAvatar;
    onError?.(event);
  }} />;
}
