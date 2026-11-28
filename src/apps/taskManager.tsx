import { useAppManager } from '../context/useAppManager';
import { LinuxTool } from '../components/LinuxControls';

export default function TaskManager() {
  const { windowManager, closeApp } = useAppManager();
  return <section className="h-full overflow-auto bg-white text-gray-900 p-5">
    <h2 className="text-xl font-semibold mb-4">Running apps</h2>
    {windowManager.windows.map(w => <div key={w.instanceId} className="flex items-center justify-between border-b py-2">
      <span>{w.name}</span><button className="stiya-media__button" onClick={() => closeApp(w.instanceId)}>Close window</button>
    </div>)}
    <LinuxTool tool="processes" label="Manage Linux processes" />
  </section>;
}
