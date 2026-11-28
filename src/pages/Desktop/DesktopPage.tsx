import ClockAlerts from '../../apps/clock/ClockAlerts';
import { BrowserDownloadNotifications } from '../../components/desktop/BrowserDownloadNotifications';
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DesktopBackground } from "../../components/desktop/DesktopBackground";
import { DesktopIcon } from "../../components/desktop/DesktopIcon";
import { WindowLayer } from "../../components/window/WindowLayer";
import { AppManagerProvider } from "../../context/useAppManager";
import { useBattery, useClock } from "../../hooks/useSystemHooks";
import { useDesktopIcons } from "../../hooks/useDesktopIcons";
import { desktopAppRegistry, taskBarAppsRegistry } from "../../apps/appRegistry";
import { useWindowManager } from "../../hooks/useWindowManager";
import { usePanelManager } from "../../hooks/usePanelManager";
import { OverlayLayer } from "../../components/overlay/OverlayLayer";
import { Taskbar } from "../../components/taskbar/Taskbar";
import { useStiyaSettings } from "../../store/useStiyaSettings";
import { useSetupStore } from "../../store/useSetupStore";
import { useDesktopTheme } from "../../components/desktop/useDesktopTheme";
import { useInstalledApps } from '../../store/useInstalledApps';
import { availableAppRegistry } from '../../apps/webView/installedAppRegistry';
import { useOpenBrowserUrl } from '../../hooks/useBrowserLinks';
import "./desktopPreferences.css";

const baseDesktopIcons = Object.values(desktopAppRegistry).map(({ id, name, icon }) => ({ id, name, icon, x: 0, y: 0 }));
const taskbarApps = Object.values(taskBarAppsRegistry);
const defaultPinnedApps = taskbarApps.map(app => app.id);

export default function DesktopPage() {

    const { removedIds, customApps } = useInstalledApps();
    const availableApps = useMemo(() => availableAppRegistry(customApps), [customApps]);
    const allApps = useMemo(() => Object.fromEntries(Object.entries(availableApps).filter(([id]) => !removedIds.includes(id))), [availableApps, removedIds]);
    const desktopIcons = useMemo(() => [
        ...baseDesktopIcons.filter(app => Object.hasOwn(allApps, app.id)),
        ...customApps.filter(app => Object.hasOwn(allApps, app.id)).map(app => ({ id: app.id, name: app.name, icon: allApps[app.id].icon, x: 0, y: 0 })),
    ], [allApps, customApps]);
    const windowManager = useWindowManager();
    const panels = usePanelManager();
    const battery = useBattery();
    const theme = useDesktopTheme();
    const { accent, brightness, desktopIcons: showIcons, desktopIconSize, reducedMotion } = useStiyaSettings(state => state.preferences);

    const [desktopEl, setDesktopEl] = useState<HTMLDivElement | null>(null);
    const taskbarRef = useRef<HTMLDivElement | null>(null);
    const [constraintEl, setConstraintEl] = useState<HTMLDivElement | null>(null);
    const { closeAll, openContextMenu, openPanel } = panels;
    const openAssistant = useCallback(() => openPanel('bot'), [openPanel]);
    const openWifi = useCallback(() => openPanel('wifi'), [openPanel]);
    const { openWindow } = windowManager;
    useOpenBrowserUrl(windowManager, allApps.chrome, closeAll);

    const {
        icons,
        selectedIds,
        selectionBox,
        onIconMouseDown,
        onDesktopMouseDown,
        autoArrange,
    } = useDesktopIcons({
        icons: desktopIcons,
        desktopEl,
        taskbarHeight: 64,
    });

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && (e.key === 'a' || e.key === 'A')) {
                if (e.target instanceof Element && e.target.closest('input, textarea, [contenteditable], .window-app')) return;
                e.preventDefault();
            }
            if (e.key === 'Escape') closeAll();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [closeAll]);

    const openApp = useCallback((appId: string) => {
        const def = allApps[appId];
        if (!def) return;
        closeAll();
        openWindow(def);
    }, [allApps, closeAll, openWindow]);

    const appManagerValue = useMemo(() => ({
        openApp,
        openAssistant,
        openWifi,
        defaultPinnedApps,
        closeApp: windowManager.closeWindow,
        allApps,
        availableApps,
        windowManager,
    }), [openApp, openAssistant, openWifi, windowManager, allApps, availableApps]);

    const handleContextMenu = useCallback((e: React.MouseEvent) => {
        const target = e.target;
        if (!(target instanceof Element) || target.closest('.window-app')) return;
        e.preventDefault();
        const id = target.closest<HTMLElement>('[data-desktop-icon]')?.dataset.desktopIcon;
        openContextMenu(e.clientX, e.clientY, id);
    }, [openContextMenu]);

    return (
        <AppManagerProvider value={appManagerValue}>
            <div className="stiya-desktop h-screen w-screen overflow-hidden select-none relative bg-[#0c0b0c]"
                data-theme={theme} data-reduced-motion={reducedMotion} data-icon-size={desktopIconSize}
                style={{ "--stiya-accent": accent } as React.CSSProperties}>

                {/* Background Image */}
                <DesktopBackground />

                {/* Main Bare Desktop Container with structural events */}
                <div 
                    ref={setDesktopEl}
                    onMouseDown={onDesktopMouseDown} // Rubber-band selection trigger
                    onContextMenu={handleContextMenu} 
                    className="absolute inset-0 w-full h-full z-10"
                >
                    {/* Rubber-band active selection overlay bounding box */}
                    {selectionBox && (
                        <div
                            className="absolute bg-white/5 border-2 border-white/15 backdrop-blur-xs rounded pointer-events-none z-0"
                            style={{
                                left: selectionBox.x,
                                top: selectionBox.y,
                                width: selectionBox.w,
                                height: selectionBox.h,
                            }}
                        />
                    )}

                    <DesktopWatermark />

                    {/* Desktop icons & Active Workspace Boundaries */}
                    <div ref={setConstraintEl} className="absolute inset-x-0 top-0 bottom-16">
                        {showIcons && icons.map(icon => (
                            <DesktopIcon
                                key={icon.id}
                                icon={icon}
                                isSelected={selectedIds.has(icon.id)}
                                onMouseDown={e => onIconMouseDown(e, icon.id)}
                                onDoubleClick={() => openApp(icon.id)}
                            />
                        ))}

                        {/* Layer 3: Active Draggable Windows Layer */}
                        <WindowLayer manager={windowManager} constraintEl={constraintEl} />
                    </div>
                </div>

                {/* Layer 4: System Overlays Manager (Start Menu, Context Menu, Settings Panel) */}
                <div data-panel className="fixed inset-0 z-[39000] pointer-events-none">
                    <div>
                        <OverlayLayer
                            panels={panels}
                            allApps={allApps}
                            battery={battery}
                            windowManager={windowManager}
                            onOpenApp={openApp}
                            onArrangeIcons={autoArrange}
                        />
                    </div>
                </div>

                <ClockAlerts />
                <BrowserDownloadNotifications />

                {/* Layer 5: Primary Taskbar Dock Controls */}
                <Taskbar
                    taskbarApps={taskbarApps.filter(app => Object.hasOwn(allApps, app.id))}
                    allApps={allApps}
                    windowManager={windowManager}
                    panels={panels}
                    battery={battery}
                    onOpenApp={openApp}
                    onToggleBot={() => panels.togglePanel('bot')}
                    taskbarRef={taskbarRef as React.RefObject<HTMLDivElement>}
                />
                {brightness < 100 && <div className="stiya-display-dimmer" aria-hidden="true" style={{ opacity: (100 - brightness) * .006 }} />}
            </div>
        </AppManagerProvider>
    );
}

function DesktopWatermark() {
    const clock = useClock();
    const { desktopDate, desktopClock, desktopLabel } = useStiyaSettings(state => state.preferences);
    const label = useSetupStore(state => state.wizardData.auth?.name ||
        (state.wizardData.localProfile ? state.wizardData.pcName : "Harsh Kumar Singh"));
    return (
        <div className="absolute flex flex-col items-end gap-2 pointer-events-none z-1 justify-self-end p-4">
            {desktopClock && <h1 className="text-2xl text-white font-light text-shadow-gray-900 tracking-wide">{clock.timeFull}</h1>}
            {desktopDate && <h1 className="text-sm text-white/70 font-normal text-shadow-gray-900 tracking-wider">{clock.dateShort}</h1>}
            {desktopLabel && <h1 className="text-xs text-white/70 font-semibold text-shadow-gray-900 tracking-wider">{label}</h1>}
        </div>
    );
}
