import { LiveConsole } from "../components/console/SystemConsolePrimitives";
import { HUDFrame } from "../components/hud/HUDFrame";
import { useHudStore } from "../stores/hudStore";

export function LiveConsolePage() {
  const { wsStatus, consoleEntries } = useHudStore();
  return (
    <div className="mx-auto max-w-[1640px] space-y-4 px-3 pt-2 pb-24 sm:px-4">
      <HUDFrame
        title="LIVE CONSOLE // SANITIZED EVENT STREAM"
        subtitle="Streams authorized real-time application telemetry & events; zero secrets or raw OS shell exposure"
        badge={`${wsStatus.toUpperCase()} · ${consoleEntries.length} FRAMES`}
      >
        <LiveConsole maxHeightClass="max-h-[540px]" />
      </HUDFrame>
    </div>
  );
}
