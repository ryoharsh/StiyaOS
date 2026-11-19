import { useEffect } from 'react';
import { useDesktopNotifications } from '../../store/useDesktopNotifications';

export function BrowserDownloadNotifications() {
  useEffect(() => window.stiyaBrowser?.onDownloadFinished?.(({ id, name, state }) => {
    useDesktopNotifications.getState().post({
      id: 'browser-download-' + id, appId: 'chrome',
      title: state === 'completed' ? 'Download complete' : 'Download interrupted', detail: name,
    });
  }), []);
  return null;
}
