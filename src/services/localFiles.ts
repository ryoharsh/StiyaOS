import type { ApiResult } from '../types';
import type { FileItem } from './fileService';
import type { FolderContents, FolderItem } from './folderService';

type Operations = {
    list: { args: { id: string }; data: FolderContents };
    create: { args: { parent: string | null; name: string }; data: FolderItem };
    rename: { args: { id: string; kind: 'file' | 'folder'; name: string }; data: FileItem | FolderItem };
    trash: { args: { id: string; kind: 'file' | 'folder' }; data: null };
    read: { args: { id: string }; data: { bytes: Uint8Array<ArrayBuffer>; mimeType: string } };
    import: { args: { folder: string | null }; data: FileItem | null };
    saveCopy: { args: { id: string }; data: boolean };
};

type NativeFileBridge = {
    operate<K extends keyof Operations>(command: K, args: Operations[K]['args']): Promise<ApiResult<Operations[K]['data']>>;
};

declare global {
    interface Window {
        stiyaFiles?: NativeFileBridge;
    }
}

export async function localFiles<K extends keyof Operations>(command: K, args: Operations[K]['args']): Promise<ApiResult<Operations[K]['data']>> {
    try {
        if (window.stiyaFiles) return await window.stiyaFiles.operate(command, args);
    } catch {
        return { success: false, data: null, error: 'Could not reach the local filesystem.' };
    }
    return { success: false, data: null, error: 'The local filesystem is unavailable.' };
}
