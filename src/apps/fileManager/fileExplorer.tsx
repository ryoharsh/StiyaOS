import { useState } from "react";
import { CenterContent } from "./components/centerContent";
import { RightSidebar } from "./components/rightSiderBar";
import { LeftSidebar } from "./components/sidebar";

import { useFileExplorerStore } from "../../store/useFileStore";
import "./fileExplorer.css";

export default function FileExplorer({ initialCreateFolder = false }: { initialCreateFolder?: boolean }) {
  const [search, setSearch] = useState("");
  const selectedId = useFileExplorerStore(state => state.selectedFile?._id);
  return(
    <div className="sti-explorer-frame">
      <div className="sti-explorer-layout bg-gradient-to-br from-[#EFF1F3] to-[#EEF2F5] h-full w-full flex flex-col md:flex-row justify-between md:space-x-2 space-y-2 md:space-y-0 p-2 hidesb overflow-hidden">
        <LeftSidebar search={search} setSearch={setSearch} />
        <CenterContent initialCreateFolder={initialCreateFolder} search={search} clearSearch={() => setSearch("")} />
        <RightSidebar key={selectedId} />
      </div>
    </div>
  );
}
