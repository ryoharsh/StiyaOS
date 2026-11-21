import type { AppDefinition } from '../../types';
import type { CustomWebApp } from '../../store/useInstalledApps';
import { allApps } from '../appRegistry';
import WebViewApps from './webViewApps';
import { websiteAppIcon } from '../../utils/appIcons';

export function availableAppRegistry(customApps: CustomWebApp[]): Record<string, AppDefinition> {
  return { ...allApps, ...Object.fromEntries(customApps.map(app => [app.id, {
    id: app.id, name: app.name,
    defaultSize: { width: 1200, height: 760 },
    icon: app.icon || websiteAppIcon(app.url),
    component: <WebViewApps url={app.url} />,
    windowOptions: { minWidth: 480, minHeight: 400 },
  }])) };
}
