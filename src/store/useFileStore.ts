import { create } from "zustand";
import { fileService, type FileItem } from "../services/fileService";
import { folderService, type FolderItem } from "../services/folderService";
import { localFiles } from "../services/localFiles";

interface BreadcrumbEntry {
  id: string; // "root" or folder _id
  name: string;
}

interface FileExplorerState {
  // navigation
  currentFolderId: string; // "root" or a folder _id
  breadcrumb: BreadcrumbEntry[];

  // data
  folders: FolderItem[];
  files: FileItem[];
  loading: boolean;
  error: string | null;

  // selection (drives RightSidebar)
  selectedFile: FileItem | null;

  // upload
  uploading: boolean;

  // actions
  fetchContents: () => Promise<void>;
  openFolder: (folder: FolderItem) => Promise<void>;
  goToBreadcrumb: (index: number) => Promise<void>;
  goToRoot: () => Promise<void>;

  selectFile: (file: FileItem | null) => void;

  createFolder: (name: string) => Promise<void>;
  renameFolder: (id: string, name: string) => Promise<void>;
  deleteFolder: (id: string) => Promise<void>;

  uploadFile: (file?: File) => Promise<void>;
  downloadFile: (id: string, filename: string) => Promise<void>;
  renameFile: (id: string, name: string) => Promise<void>;
  deleteFile: (id: string) => Promise<void>;
}

const rootBreadcrumb: BreadcrumbEntry[] = [{ id: "root", name: "Home" }];

export const useFileExplorerStore = create<FileExplorerState>((set, get) => {
  let latestRequest = 0;
  let pendingBreadcrumb: BreadcrumbEntry[] | null = null;

  async function loadContents(breadcrumb: BreadcrumbEntry[]) {
    const requestId = ++latestRequest;
    const id = breadcrumb[breadcrumb.length - 1].id;
    pendingBreadcrumb = breadcrumb;
    set({ loading: true, error: null });

    const res = await folderService.getFolderContents(id);
    if (requestId !== latestRequest) return;
    pendingBreadcrumb = null;

    if (!res.success || !res.data) {
      set({ loading: false, error: res.success ? "Unable to load folder contents." : res.error });
      return;
    }

    const { folders, files } = res.data;
    set(state => ({
      breadcrumb,
      folders,
      files,
      currentFolderId: id,
      selectedFile: id === state.currentFolderId
        ? files.find(file => file._id === state.selectedFile?._id) ?? null
        : null,
      loading: false,
    }));
  }

  return {
    currentFolderId: "root",
    breadcrumb: rootBreadcrumb,

    folders: [],
    files: [],
    loading: false,
    error: null,

    selectedFile: null,

    uploading: false,

    fetchContents: () => loadContents(pendingBreadcrumb ?? get().breadcrumb),

    openFolder: (folder) => {
      set({ selectedFile: null });
      return loadContents([...get().breadcrumb, { id: folder._id, name: folder.name }]);
    },

    goToBreadcrumb: async (index) => {
      const { breadcrumb } = get();
      if (!breadcrumb[index]) return;
      set({ selectedFile: null });
      await loadContents(breadcrumb.slice(0, index + 1));
    },

    goToRoot: () => {
      set({ selectedFile: null });
      return loadContents(rootBreadcrumb);
    },

    selectFile: (file) => set({ selectedFile: file }),

    createFolder: async (name) => {
      const { currentFolderId } = get();
      const parent = currentFolderId === "root" ? null : currentFolderId;
      const res = await folderService.createFolder({ name, parent });

      if (!res.success) {
        set({ error: res.error });
        return;
      }
      await get().fetchContents();
    },

    renameFolder: async (id, name) => {
      const res = await folderService.renameFolder({ id, name });
      if (!res.success) {
        set({ error: res.error });
        return;
      }
      await get().fetchContents();
    },

    deleteFolder: async (id) => {
      const res = await folderService.deleteFolder(id);
      if (!res.success) {
        set({ error: res.error });
        return;
      }
      await get().fetchContents();
    },

    uploadFile: async (file) => {
      if (!file && !window.stiyaFiles) return;
      const { currentFolderId } = get();
      const folder = currentFolderId === "root" ? null : currentFolderId;

      set({ uploading: true, error: null });
      const res = window.stiyaFiles
        ? await localFiles('import', { folder })
        : await fileService.uploadFile({ file: file!, folder });
      set({ uploading: false });

      if (!res.success) {
        set({ error: res.error });
        return;
      }
      if (!file && !res.data) return;
      await get().fetchContents();
    },

    downloadFile: async (id, filename) => {
      const res = await fileService.downloadFile(id, filename);
      if (!res.success) {
        set({ error: res.error });
      }
    },

    renameFile: async (id, name) => {
      const { selectedFile, currentFolderId } = get();
      const res = await fileService.renameFile({ id, name });
      if (!res.success) {
        set({ error: res.error });
        return;
      }
      const restoreSelection = selectedFile?._id === id && get().selectedFile?._id === id;
      await get().fetchContents();
      if (restoreSelection && currentFolderId === get().currentFolderId && !get().selectedFile) {
        const renamed = get().files.find(file => file._id === res.data?._id);
        if (renamed) set({ selectedFile: renamed });
      }
    },

    deleteFile: async (id) => {
      const res = await fileService.deleteFile(id);
      if (!res.success) {
        set({ error: res.error });
        return;
      }
      const { selectedFile } = get();
      if (selectedFile?._id === id) {
        set({ selectedFile: null });
      }
      await get().fetchContents();
    },
  };
});
