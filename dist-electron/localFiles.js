import { constants } from 'node:fs';
import { copyFile, lstat, mkdir, open, readdir, realpath } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { basename, extname, join } from 'node:path';
import { promisify } from 'node:util';
const exec = promisify(execFile);
const previewLimit = 64 * 1024 * 1024;
const mimeTypes = new Map(Object.entries({
    avif: 'image/avif', bmp: 'image/bmp', gif: 'image/gif', ico: 'image/x-icon',
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', svg: 'image/svg+xml', webp: 'image/webp',
    flac: 'audio/flac', m4a: 'audio/mp4', mp3: 'audio/mpeg', oga: 'audio/ogg', opus: 'audio/opus', wav: 'audio/wav',
    mp4: 'video/mp4', webm: 'video/webm', txt: 'text/plain', md: 'text/markdown', json: 'application/json',
}));
class LocalFileError extends Error {
}
function visibleName(name) {
    return typeof name === 'string' && name.length > 0 && !name.startsWith('.') && !/[\/\\\x00-\x1f\x7f]/.test(name);
}
function validateName(name) {
    if (!visibleName(name) || Buffer.byteLength(name) > 255) {
        throw new LocalFileError('Enter a valid name for a visible file or folder.');
    }
}
function idFor(parts) {
    return parts.length ? 'home:' + parts.join('/') : 'root';
}
function partsFor(id) {
    if (id === 'root' || id === null)
        return [];
    if (typeof id !== 'string' || !id.startsWith('home:') || id.length > 8192) {
        throw new LocalFileError('This location is outside Home.');
    }
    const parts = id.slice(5).split('/');
    parts.forEach(validateName);
    return parts;
}
function mimeType(name) {
    return mimeTypes.get(extname(name).slice(1).toLowerCase()) ?? 'application/octet-stream';
}
function describe(parts, stat) {
    const name = parts.at(-1);
    const parent = parts.length > 1 ? idFor(parts.slice(0, -1)) : null;
    const common = {
        _id: idFor(parts), name, owner: '', createdAt: stat.birthtime.toISOString(), updatedAt: stat.mtime.toISOString(),
    };
    if (stat.isDirectory())
        return { ...common, parent };
    return { ...common, originalName: name, mimeType: mimeType(name), size: stat.size, diskPath: '', folder: parent };
}
export function createLocalFileService({ home, pickFile, pickDestination, trashItem }) {
    async function resolveEntry(id, kind) {
        const parts = partsFor(id);
        const root = await realpath(home);
        const path = join(root, ...parts);
        if (await realpath(path) !== path)
            throw new LocalFileError('Symbolic links are unavailable in Home.');
        const stat = await lstat(path);
        if (kind === 'folder' ? !stat.isDirectory() : !stat.isFile()) {
            throw new LocalFileError(kind === 'folder' ? 'This is not a folder.' : 'This is not a regular file.');
        }
        return { parts, path, stat };
    }
    async function existingEntry(id, kind) {
        const entry = await resolveEntry(id, kind);
        if (!entry.parts.length)
            throw new LocalFileError('Home cannot be changed.');
        return entry;
    }
    const operations = {
        async list({ id }) {
            const { path, parts } = await resolveEntry(id, 'folder');
            const entries = await readdir(path, { withFileTypes: true });
            const folders = [], files = [];
            for (const entry of entries) {
                if (!visibleName(entry.name) || (!entry.isDirectory() && !entry.isFile()))
                    continue;
                const item = [...parts, entry.name];
                const stat = await lstat(join(path, entry.name)).catch(error => {
                    if (error.code !== 'ENOENT')
                        throw error;
                    return null;
                });
                if (stat?.isDirectory())
                    folders.push(describe(item, stat));
                if (stat?.isFile())
                    files.push(describe(item, stat));
            }
            const byName = (left, right) => left.name.localeCompare(right.name, undefined, { numeric: true });
            return { folders: folders.sort(byName), files: files.sort(byName) };
        },
        async create({ parent, name }) {
            validateName(name);
            const folder = await resolveEntry(parent, 'folder');
            const path = join(folder.path, name);
            await mkdir(path);
            return describe([...folder.parts, name], await lstat(path));
        },
        async rename({ id, kind, name }) {
            validateName(name);
            const entry = await existingEntry(id, kind);
            if (name === entry.parts.at(-1))
                return describe(entry.parts, entry.stat);
            const parent = await resolveEntry(idFor(entry.parts.slice(0, -1)), 'folder');
            const target = join(parent.path, name);
            const collision = await lstat(target).then(() => true, error => {
                if (error.code !== 'ENOENT')
                    throw error;
                return false;
            });
            if (collision)
                throw new LocalFileError('A file or folder with that name already exists.');
            await exec('/usr/bin/mv', ['--no-clobber', '--no-target-directory', '--', entry.path, target], { timeout: 5000 });
            const sourceStillExists = await lstat(entry.path).then(() => true, error => {
                if (error.code !== 'ENOENT')
                    throw error;
                return false;
            });
            if (sourceStillExists)
                throw new LocalFileError('A file or folder with that name already exists.');
            return describe([...parent.parts, name], await lstat(target));
        },
        async trash({ id, kind }) {
            const entry = await existingEntry(id, kind);
            await trashItem(entry.path);
            return null;
        },
        async read({ id }) {
            const entry = await existingEntry(id, 'file');
            const file = await open(entry.path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
            try {
                const stat = await file.stat();
                if (!stat.isFile())
                    throw new LocalFileError('This is not a regular file.');
                if (stat.size > previewLimit)
                    throw new LocalFileError('This file is too large to preview. Use Save a Copy.');
                const buffer = Buffer.alloc(stat.size);
                let offset = 0;
                while (offset < buffer.length) {
                    const { bytesRead } = await file.read(buffer, offset, buffer.length - offset, offset);
                    if (!bytesRead)
                        break;
                    offset += bytesRead;
                }
                return { bytes: new Uint8Array(buffer.buffer, buffer.byteOffset, offset), mimeType: mimeType(entry.parts.at(-1)) };
            }
            finally {
                await file.close();
            }
        },
        async import({ folder }, event) {
            const from = await pickFile(event);
            if (!from)
                return null;
            const name = basename(from);
            validateName(name);
            if (!(await lstat(from)).isFile())
                throw new LocalFileError('Choose a regular file to import.');
            const into = await resolveEntry(folder, 'folder');
            const destination = join(into.path, name);
            await copyFile(from, destination, constants.COPYFILE_EXCL);
            return describe([...into.parts, name], await lstat(destination));
        },
        async saveCopy({ id }, event) {
            const from = await existingEntry(id, 'file');
            const destination = await pickDestination(event, from.parts.at(-1));
            if (!destination)
                return false;
            const checked = await existingEntry(id, 'file');
            await copyFile(checked.path, destination, constants.COPYFILE_EXCL);
            return true;
        },
    };
    return async function operate(command, args, event) {
        try {
            if (!Object.hasOwn(operations, command) || !args || typeof args !== 'object') {
                throw new LocalFileError('Unsupported file operation.');
            }
            if ((command === 'rename' || command === 'trash') && args.kind !== 'file' && args.kind !== 'folder') {
                throw new LocalFileError('Unsupported file type.');
            }
            return { success: true, data: await operations[command](args, event), error: null };
        }
        catch (error) {
            let message = 'The filesystem could not complete this operation.';
            if (error instanceof LocalFileError)
                message = error.message;
            else if (error.code === 'ENOENT')
                message = 'This file or folder no longer exists.';
            else if (error.code === 'EEXIST')
                message = 'A file or folder with that name already exists.';
            else if (error.code === 'EACCES' || error.code === 'EPERM')
                message = 'Linux denied access to this location.';
            else if (error.code === 'ENOSPC')
                message = 'This drive has no free space.';
            else if (command === 'trash')
                message = 'This item could not be moved to Trash.';
            return { success: false, data: null, error: message };
        }
    };
}
