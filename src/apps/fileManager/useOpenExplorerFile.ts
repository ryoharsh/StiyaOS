import { cloneElement, isValidElement, useEffect, useRef, useState } from 'react';
import { useAppManager } from '../../context/useAppManager';
import { fileService, type FileItem } from '../../services/fileService';

const handlers = {
    gallery: { name: 'Gallery', media: 'image/', extensions: /^(avif|bmp|gif|heic|ico|jpe?g|png|svg|webp)$/ },
    music: { name: 'Music Player', media: 'audio/', extensions: /^(aac|flac|m4a|mp3|oga|ogg|opus|wav)$/ },
    video: { name: 'Video Player', media: 'video/', extensions: /^(m4v|mkv|mov|mp4|ogv|webm)$/ },
    notepad: { name: 'Notepad', media: 'text/', extensions: /^(c|conf|cpp|css|csv|htm|html|ini|java|js|json|jsx|log|markdown|md|py|rs|sh|sql|ts|tsx|txt|xml|yaml|yml)$/ },
} as const;

type FileApp = keyof typeof handlers;
const appIds = Object.keys(handlers) as FileApp[];

export function getFileApp(file: FileItem): FileApp | undefined {
    const mime = file.mimeType?.toLowerCase().split(';')[0].trim() ?? '';
    const declared = appIds.find(id => mime.startsWith(handlers[id].media));
    if (declared) return declared;
    if (/^application\/(?:json|xml|javascript|yaml|[^/]+\+(?:json|xml))$/.test(mime)) return 'notepad';
    if (mime && mime !== 'application/octet-stream' && mime !== 'application/ogg') return undefined;
    const extension = (file.originalName || file.name).toLowerCase().match(/\.([^.]+)$/)?.[1] ?? '';
    return appIds.find(id => handlers[id].extensions.test(extension));
}

export function getFileAppName(file: FileItem) {
    const app = getFileApp(file);
    return app && handlers[app].name;
}

export function useOpenExplorerFile() {
    const { allApps, windowManager } = useAppManager();
    const [readError, setReadError] = useState<string | null>(null);
    const request = useRef<AbortController | null>(null);
    useEffect(() => () => {
        request.current?.abort();
        request.current = null;
    }, []);

    async function openFile(file: FileItem, asDownload = false) {
        if (request.current) return;
        const controller = new AbortController();
        request.current = controller;
        setReadError(null);
        try {
            const id = asDownload ? undefined : getFileApp(file);
            const app = id ? allApps[id] : undefined;
            if (!app || !isValidElement<{ initialFile?: File }>(app.component)) {
                const result = await fileService.downloadFile(file._id, file.name, controller.signal);
                if (!result.success) throw new Error(result.error ?? 'Could not download this file.');
                return;
            }
            const result = await fileService.fetchFileBlob(file._id, controller.signal);
            controller.signal.throwIfAborted();
            if (!result.success) throw new Error(result.error);
            const lastModified = Date.parse(file.updatedAt);
            const mime = file.mimeType || result.blob.type;
            const generic = !mime || mime === "application/octet-stream";
            const type = generic && /\.svg$/i.test(file.originalName || file.name)
                ? "image/svg+xml"
                : generic ? result.blob.type || mime : mime;
            const input = new File([result.blob], file.name, {
                type,
                lastModified: Number.isFinite(lastModified) ? lastModified : undefined,
            });
            windowManager.openWindow({ ...app, component: cloneElement(app.component, { initialFile: input }) });
        } catch (failure) {
            if (!controller.signal.aborted) {
                setReadError(failure instanceof Error ? failure.message : 'Could not open this file.');
            }
        } finally {
            if (request.current === controller) request.current = null;
        }
    }

    return { openFile, readError };
}
