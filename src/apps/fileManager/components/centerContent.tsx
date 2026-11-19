import { DotsThreeIcon, GridFourIcon, ListIcon, PlusIcon, TrashIcon, CaretRightIcon } from "@phosphor-icons/react";
import React, { useEffect, useRef, useState, useId } from "react";
import { useFileExplorerStore } from "../../../store/useFileStore";
import { getFileAppName, useOpenExplorerFile } from "../useOpenExplorerFile";
import type { FolderItem } from "../../../services/folderService";
import { fileService, type FileItem } from "../../../services/fileService";

type GradientStop = {
    offset: string;
    color: string;
    opacity?: number;
};

type Gradient =
    | { id?: string; type?: "linear"; stops: GradientStop[]; x1?: string; y1?: string; x2?: string; y2?: string }
    | { id?: string; type: "radial"; stops: GradientStop[] };

type Fill = string | Gradient | null;

export const FolderGradient: React.FC<{
    upper?: Fill;
    lower?: Fill;
    size?: number | string;
    className?: string;
}> = ({ upper = "#ffffff", lower = "#333333", size = 23, className }) => {
    const reactId = useId();
    const topId = `folder-top-${reactId}`;
    const bottomId = `folder-bottom-${reactId}`;

    const isGradient = (f: Fill): f is Gradient => typeof f === "object" && f !== null;

    const renderGradientDef = (id: string, g: Gradient) => {
        if (g.type === "radial") {
            return (
                <radialGradient id={id}>
                    {g.stops.map((stop, i) => (
                        <stop key={i} offset={stop.offset} stopColor={stop.color} stopOpacity={stop.opacity ?? 1} />
                    ))}
                </radialGradient>
            );
        }

        const x1 = g.x1 ?? "0%";
        const y1 = g.y1 ?? "0%";
        const x2 = g.x2 ?? "100%";
        const y2 = g.y2 ?? "100%";

        return (
            <linearGradient id={id} x1={x1} y1={y1} x2={x2} y2={y2}>
                {g.stops.map((stop, i) => (
                    <stop key={i} offset={stop.offset} stopColor={stop.color} stopOpacity={stop.opacity ?? 1} />
                ))}
            </linearGradient>
        );
    };

    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 200 175"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className={className}
            aria-hidden
            role="img"
        >
            <defs>
                {isGradient(upper) && renderGradientDef(topId, upper)}
                {isGradient(lower) && renderGradientDef(bottomId, lower)}
            </defs>
            <path
                d="M0 30C0 13.4315 13.4315 0 30 0H57H88.46C99.2953 0 109.289 5.84274 114.603 15.2851L115.632 17.1131C117.404 20.2605 120.735 22.2081 124.347 22.2081H170C186.569 22.2081 200 35.6396 200 52.2081V86.1675V145C200 161.569 186.569 175 170 175H30C13.4315 175 0 161.569 0 145V30Z"
                fill={isGradient(upper) ? `url(#${topId})` : (upper as string)}
            />
            <rect
                y="45"
                width="200"
                height="130"
                rx="30"
                fill={isGradient(lower) ? `url(#${bottomId})` : (lower as string)}
            />
        </svg>
    );
};

function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} b`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} kb`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} mb`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} gb`;
}

function isImage(mimeType: string): boolean {
    return Boolean(mimeType?.startsWith("image/"));
}

/**
 * Plain <img src="..."> can't send an Authorization header, and the download
 * route requires one. fileService.fetchFileBlob() handles auth + silent
 * refresh-retry on token expiry, so we just turn its blob into an object URL.
 */
const AuthenticatedThumbnail: React.FC<{ fileId: string }> = ({ fileId }) => {
    const [src, setSrc] = useState<string | null>(null);

    useEffect(() => {
        let objectUrl: string | null = null;
        const controller = new AbortController();
        void fileService.fetchFileBlob(fileId, controller.signal).then(result => {
            if (controller.signal.aborted || !result.success) return;
            objectUrl = URL.createObjectURL(result.blob);
            setSrc(objectUrl);
        }).catch(() => { /* Leave the neutral thumbnail placeholder after a failed request. */ });
        return () => {
            controller.abort();
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [fileId]);

    if (!src) {
        return (
            <div className="w-full h-40 sm:h-44 mb-2 rounded-3xl bg-gray-100 items-center justify-center flex text-gray-400" />
        );
    }

    return (
        <img
            src={src}
            alt=""
            className="w-full h-40 sm:h-44 mb-2 rounded-3xl bg-gray-100 items-center justify-center flex text-gray-400 object-cover"
        />
    );
};

export const CenterContent = ({ search, clearSearch, initialCreateFolder }: { search: string; clearSearch: () => void; initialCreateFolder: boolean }) => {
    const {
        folders,
        files,
        loading,
        error,
        breadcrumb,
        selectedFile,
        uploading,
        fetchContents,
        openFolder,
        goToBreadcrumb,
        selectFile,
        createFolder,
        renameFolder,
        deleteFolder,
        uploadFile,
        deleteFile,
    } = useFileExplorerStore();

    const { openFile, readError } = useOpenExplorerFile();
    const [fileLayout, setFileLayout] = useState<"grid" | "list">("grid");
    const [menuFileId, setMenuFileId] = useState<string | null>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const creating = useRef(false);
    const [creatingFolder, setCreatingFolder] = useState(initialCreateFolder);
    const [newFolderName, setNewFolderName] = useState("");
    const [editingFolder, setEditingFolder] = useState<{ id: string; name: string } | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        void fetchContents();
    }, [fetchContents]);

    useEffect(() => {
        if (!menuFileId) return;
        function closeOutside(event: PointerEvent) {
            if (event.target instanceof Node && !menuRef.current?.contains(event.target)) setMenuFileId(null);
        }
        document.addEventListener("pointerdown", closeOutside);
        return () => document.removeEventListener("pointerdown", closeOutside);
    }, [menuFileId]);

    const term = search.trim().toLowerCase();
    const matchingFolders = folders.filter(folder => folder.name.toLowerCase().includes(term));
    const matchingFiles = files.filter(file => file.name.toLowerCase().includes(term));

    const currentFolderName = breadcrumb[breadcrumb.length - 1]?.name ?? "Home";

    const handleCreateFolder = async () => {
        if (creating.current) return;
        if (!newFolderName.trim()) {
            setCreatingFolder(false);
            return;
        }
        creating.current = true;
        try {
            await createFolder(newFolderName.trim());
            if (useFileExplorerStore.getState().error) return;
            clearSearch();
            setNewFolderName("");
            setCreatingFolder(false);
        } finally {
            creating.current = false;
        }
    };

    const handleUploadClick = () => {
        if (window.stiyaFiles) {
            clearSearch();
            void uploadFile();
        } else {
            fileInputRef.current?.click();
        }
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.currentTarget.value = "";
        if (file) { clearSearch(); await uploadFile(file); }
    };

    const handleDeleteFolder = async (e: React.MouseEvent, folder: FolderItem) => {
        e.stopPropagation();
        if (window.confirm(window.stiyaFiles ? `Move "${folder.name}" and its contents to Trash?` : `Delete "${folder.name}" and everything inside it? This can't be undone.`)) {
            await deleteFolder(folder._id);
        }
    };

    const handleDeleteFile = async (e: React.MouseEvent, file: FileItem) => {
        e.stopPropagation();
        if (window.confirm(window.stiyaFiles ? `Move "${file.name}" to Trash?` : `Delete "${file.name}"?`)) {
            await deleteFile(file._id);
        }
    };

    return (
        <div className="sti-explorer-center flex-1 h-full rounded-4xl relative min-w-0 min-h-0">
            <div className="sti-explorer-content w-full h-full">
                <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    onChange={handleFileChange}
                />

                <div className="sti-explorer-header absolute top-6 pointer-events-none flex items-center">
                    <FolderGradient
                        size={140}
                        upper={{
                            type: "linear",
                            stops: [
                                { offset: "0%", color: "#fff" },
                                { offset: "100%", color: "#f9f9f9" },
                            ],
                        }}
                        lower={{
                            type: "linear",
                            stops: [
                                { offset: "0%", color: "#F18263" },
                                { offset: "100%", color: "#F48063" },
                            ],
                        }}
                    />
                    <div className="sti-explorer-heading min-w-0 flex-1 flex items-center justify-between gap-2 pointer-events-auto">
                        <div className="min-w-0">
                            {/* breadcrumb */}
                            <div className="flex items-center gap-1 text-xs text-gray-500 mb-1 overflow-x-auto whitespace-nowrap">
                                {breadcrumb.map((crumb, i) => (
                                    <React.Fragment key={crumb.id}>
                                        {i > 0 && <CaretRightIcon size={12} />}
                                        <button
                                            onClick={() => { clearSearch(); setMenuFileId(null); void goToBreadcrumb(i); }}
                                            disabled={i === breadcrumb.length - 1}
                                            className={
                                                i === breadcrumb.length - 1
                                                    ? "text-gray-700 font-medium"
                                                    : "hover:underline"
                                            }
                                        >
                                            {crumb.name}
                                        </button>
                                    </React.Fragment>
                                ))}
                            </div>
                            <h1 className="text-gray-900 font-bold text-lg sm:text-xl truncate">{currentFolderName}</h1>
                            <p className="text-gray-600 text-sm">
                                {folders.length} folders and {files.length} files
                            </p>
                        </div>

                        <div className="flex shrink-0 gap-3">
                            <button
                                aria-label="Delete selected file"
                                disabled={!selectedFile || loading}
                                onClick={(e) => selectedFile && handleDeleteFile(e, selectedFile)}
                                className="bg-white p-2.5 rounded-full items-center justify-center flex text-gray-700 disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                                <TrashIcon size={18} />
                            </button>
                            <button
                                onClick={handleUploadClick}
                                aria-label={window.stiyaFiles ? "Import into current folder" : "Upload to current folder"}
                                disabled={uploading || loading}
                                className="bg-white p-2.5 rounded-full items-center justify-center flex text-gray-700 disabled:opacity-50"
                            >
                                <PlusIcon size={18} />
                            </button>
                        </div>
                    </div>
                </div>

                <div className="sti-explorer-scroll relative w-full h-full overflow-y-auto hidesb">
                    {(error || readError) && (
                        <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-2xl p-4 mb-2" role="alert">
                            {error || readError}
                        </div>
                    )}

                    <div className="bg-white/80 border border-gray-200 shadow-gray-300 shadow-2xl rounded-4xl sti-explorer-card backdrop-blur-sm min-w-0">
                        <div className="w-full flex justify-between items-center">
                            <h1 className="text-gray-900 font-semibold text-md">{folders.length} Folders</h1>
                            <button
                                onClick={() => setCreatingFolder(true)}
                                disabled={loading}
                                className="hover:bg-gray-100 text-gray-500 space-x-2 p-2 flex items-center rounded-xl px-4"
                            >
                                <PlusIcon size={20} />
                                <p className="text-sm text-gray-500">Create new folder</p>
                            </button>
                        </div>

                        <div className="sti-explorer-tiles sti-explorer-folders w-full mt-8 grid gap-4">
                            {creatingFolder && (
                                <div className="p-3 rounded-4xl max-w-[220px]">
                                    <FolderGradient size={140} upper={"oklch(87.2% 0.01 258.338)"} lower={"oklch(96.7% 0.003 264.542)"} />
                                    <input
                                        autoFocus
                                        value={newFolderName}
                                        onChange={(e) => setNewFolderName(e.target.value)}
                                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void handleCreateFolder(); } }}
                                        onBlur={handleCreateFolder}
                                        placeholder="Folder name"
                                        className="w-full text-sm border border-gray-300 rounded-lg px-2 py-1 outline-none"
                                    />
                                </div>
                            )}

                            {loading && folders.length === 0 && !creatingFolder && (
                                <p className="text-sm text-gray-400 col-span-full">Loading...</p>
                            )}

                            {!loading && matchingFolders.length === 0 && !creatingFolder && (
                                <p className="text-sm text-gray-400 col-span-full">{term ? "No matching folders." : "No folders here yet."}</p>
                            )}

                            {matchingFolders.map((folder) => (
                                <div
                                    key={folder._id}
                                    tabIndex={0}
                                    role="group"
                                    aria-label={folder.name}
                                    title={window.stiyaFiles ? "Press F2 to rename this folder" : undefined}
                                    onClick={() => { clearSearch(); setMenuFileId(null); void openFolder(folder); }}
                                    onKeyDown={event => {
                                        if (window.stiyaFiles && event.key === "F2" && event.target === event.currentTarget) {
                                            event.preventDefault();
                                            setEditingFolder({ id: folder._id, name: folder.name });
                                        }
                                        if (event.key === "Enter" && event.target === event.currentTarget) {
                                            event.preventDefault();
                                            clearSearch();
                                            setMenuFileId(null);
                                            void openFolder(folder);
                                        }
                                    }}
                                    className="hover:scale-96 duration-200 ease-in-out transition p-3 rounded-4xl max-w-[220px] cursor-pointer group"
                                >
                                    <FolderGradient size={140} upper={"oklch(87.2% 0.01 258.338)"} lower={"oklch(96.7% 0.003 264.542)"} />
                                    <div className="w-full items-center flex text-gray-500">
                                        <div className="flex-1 min-w-0">
                                            {editingFolder?.id === folder._id ? (
                                                <input
                                                    autoFocus
                                                    aria-label="Rename folder"
                                                    className="w-full text-sm border border-gray-300 rounded-lg px-2 py-1 outline-none"
                                                    value={editingFolder.name}
                                                    onClick={event => event.stopPropagation()}
                                                    onBlur={() => setEditingFolder(null)}
                                                    onChange={event => setEditingFolder({ id: folder._id, name: event.target.value })}
                                                    onKeyDown={event => {
                                                        if (event.key === "Escape") setEditingFolder(null);
                                                        if (event.key === "Enter") {
                                                            event.preventDefault();
                                                            const name = editingFolder.name.trim();
                                                            if (name && name !== folder.name) void renameFolder(folder._id, name);
                                                            setEditingFolder(null);
                                                        }
                                                    }}
                                                />
                                            ) : <h1 className="text-md text-gray-900 line-clamp-2 w-full">{folder.name}</h1>}
                                            <p className="text-gray-500 text-xs">folder</p>
                                        </div>
                                        <button
                                            aria-label={"Delete " + folder.name}
                                            onClick={(e) => handleDeleteFolder(e, folder)}
                                            className="opacity-0 group-hover:opacity-100 transition hover:text-red-500"
                                        >
                                            <DotsThreeIcon />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="bg-white/80 border border-gray-200 shadow-gray-300 shadow-2xl rounded-4xl sti-explorer-card mt-2 backdrop-blur-sm">
                        <div className="w-full flex justify-between items-center">
                            <h1 className="text-gray-900 font-semibold text-md">All Files</h1>
                            <div className="flex gap-4">
                                <button type="button" aria-label="Grid view" aria-pressed={fileLayout === "grid"} onClick={() => setFileLayout("grid")} className="sti-explorer-view p-3 rounded-full items-center justify-center flex">
                                    <GridFourIcon size={20} />
                                </button>
                                <button type="button" aria-label="List view" aria-pressed={fileLayout === "list"} onClick={() => setFileLayout("list")} className="sti-explorer-view p-3 rounded-full items-center justify-center flex">
                                    <ListIcon size={20} />
                                </button>
                            </div>
                        </div>

                        <div className="sti-explorer-tiles sti-explorer-files w-full mt-8 grid gap-4" data-view={fileLayout}>
                            {loading && files.length === 0 && (
                                <p className="text-sm text-gray-400 col-span-full">Loading...</p>
                            )}

                            {!loading && matchingFiles.length === 0 && (
                                <p className="text-sm text-gray-400 col-span-full">{term ? "No matching files." : "No files here yet."}</p>
                            )}

                            {matchingFiles.map((file) => (
                                <div
                                    key={file._id}
                                    tabIndex={0}
                                    role="group"
                                    aria-label={file.name}
                                    onClick={() => selectFile(file)}
                                    onDoubleClick={() => { setMenuFileId(null); void openFile(file); }}
                                    onKeyDown={event => {
                                        if (event.key === "Enter" && event.target === event.currentTarget) {
                                            event.preventDefault();
                                            selectFile(file);
                                            setMenuFileId(null);
                                            void openFile(file);
                                        }
                                    }}
                                    className={`hover:scale-96 duration-200 ease-in-out transition p-3 rounded-4xl cursor-pointer group sti-explorer-file ${
                                        selectedFile?._id === file._id ? "ring-2 ring-orange-400" : ""
                                    }`}
                                >
                                    {isImage(file.mimeType) ? (
                                        <AuthenticatedThumbnail fileId={file._id} />
                                    ) : (
                                        <div className="w-full h-40 sm:h-44 mb-2 rounded-3xl bg-gray-100 items-center justify-center flex text-gray-400">
                                            <span className="text-xs uppercase">{file.mimeType?.split("/")[1] || "file"}</span>
                                        </div>
                                    )}
                                    <div className="w-full items-center flex text-gray-500">
                                        <div className="flex-1 min-w-0">
                                            <h1 className="text-md text-gray-900 line-clamp-2 w-full">{file.name}</h1>
                                            <p className="text-gray-500 text-xs">{formatBytes(file.size)}</p>
                                        </div>
                                        <div className="relative" ref={menuFileId === file._id ? menuRef : undefined} onDoubleClick={event => event.stopPropagation()} onKeyDown={event => {
                                            if (event.key === "Escape" && menuFileId === file._id) {
                                                event.stopPropagation();
                                                setMenuFileId(null);
                                                event.currentTarget.querySelector("button")?.focus();
                                            }
                                        }}>
                                            <button type="button" aria-label={"Actions for " + file.name} aria-expanded={menuFileId === file._id}
                                                onClick={(event) => { event.stopPropagation(); selectFile(file); setMenuFileId(id => id === file._id ? null : file._id); }}
                                                className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100 transition">
                                                <DotsThreeIcon />
                                            </button>
                                            {menuFileId === file._id && <div className="sti-explorer-menu" onClick={event => event.stopPropagation()}>
                                                {getFileAppName(file) && <button type="button" onClick={() => { setMenuFileId(null); void openFile(file); }}>Open in {getFileAppName(file)}</button>}
                                                <button type="button" onClick={() => { setMenuFileId(null); void openFile(file, true); }}>{window.stiyaFiles ? 'Save a copy' : 'Download'}</button>
                                                <button type="button" onClick={event => { setMenuFileId(null); void handleDeleteFile(event, file); }}>Delete</button>
                                            </div>}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
