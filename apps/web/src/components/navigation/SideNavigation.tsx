import { ChevronLeft, ChevronRight, Wifi, X } from "lucide-react";
import { useHudStore } from "../../stores/hudStore";
import type { ModuleId } from "../../types/aether";
import { ALL_MODULES, type ModuleNavItem } from "../TacticalDock";

export interface SideNavigationProps {
  activeModule: ModuleId;
  collapsed: boolean;
  mobileOpen: boolean;
  onSelect: (id: ModuleId) => void;
  onToggleCollapsed: () => void;
  onCloseMobile: () => void;
}

const GROUPS: Array<ModuleNavItem["group"]> = [
  "Core",
  "AI Systems",
  "Engineering",
  "Operations",
  "Management",
];

function NavGroupList({
  items,
  activeModule,
  collapsed,
  onSelect,
}: {
  items: ModuleNavItem[];
  activeModule: ModuleId;
  collapsed: boolean;
  onSelect: (id: ModuleId) => void;
}) {
  return (
    <div className="space-y-1">
      {items.map((item) => {
        const Icon = item.icon;
        const active = activeModule === item.id;
        return (
          <button
            key={item.id}
            type="button"
            aria-current={active ? "page" : undefined}
            title={item.label}
            onClick={() => onSelect(item.id)}
            className={`hud-slant-left group flex w-full items-center gap-2.5 border px-2.5 py-2 text-left text-xs transition focus:ring-1 focus:ring-[#00D9F5] focus:outline-none ${
              active
                ? "border-[#00D9F5] bg-[#168BFF]/25 text-[#EAF7FC] shadow-[0_0_12px_rgba(0,217,245,0.2)]"
                : "border-[#263944]/60 bg-[#101820]/70 text-[#8BA4B3] hover:border-[#00D9F5]/50 hover:bg-[#151F29] hover:text-white"
            }`}
          >
            <Icon className={`h-4 w-4 shrink-0 ${active ? "text-[#00D9F5]" : ""}`} />
            {!collapsed && <span className="font-mono-tech truncate text-[11px]">{item.label}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function SideNavigation({
  activeModule,
  collapsed,
  mobileOpen,
  onSelect,
  onToggleCollapsed,
  onCloseMobile,
}: SideNavigationProps) {
  const { wsStatus, telemetry } = useHudStore();
  const dlKbps = telemetry?.network.download_kbps;

  return (
    <>
      <aside
        aria-label="Primary Module Navigation"
        className={`hud-glass sticky top-2 hidden h-[calc(100vh-5.2rem)] shrink-0 flex-col justify-between overflow-y-auto rounded-[2px] p-2.5 transition-all duration-200 lg:flex ${
          collapsed ? "w-[68px]" : "w-[228px]"
        }`}
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-[#263944] pb-2">
            {!collapsed && (
              <span className="font-hud text-[10px] font-semibold tracking-[0.2em] text-[#00D9F5] uppercase">
                SYSTEMS · {ALL_MODULES.length}
              </span>
            )}
            <button
              type="button"
              onClick={onToggleCollapsed}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="rounded-[2px] border border-[#263944] bg-[#090F16] p-1 text-[#8BA4B3] hover:border-[#00D9F5] hover:text-[#00D9F5]"
            >
              {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
            </button>
          </div>

          {GROUPS.map((group) => {
            const items = ALL_MODULES.filter((m) => m.group === group);
            if (items.length === 0) return null;
            return (
              <div key={group} className="space-y-1">
                {!collapsed && (
                  <p className="font-mono-tech px-1 text-[9px] tracking-[0.18em] text-[#506471] uppercase">
                    {group}
                  </p>
                )}
                <NavGroupList
                  items={items}
                  activeModule={activeModule}
                  collapsed={collapsed}
                  onSelect={onSelect}
                />
              </div>
            );
          })}
        </div>

        {/* Lower-Left Signal & Connectivity Telemetry Strip (Image 3 motif) */}
        {!collapsed && (
          <div className="mt-4 rounded-[2px] border border-[#263944] bg-[#05080D]/90 p-2">
            <div className="font-mono-tech flex items-center justify-between text-[9.5px]">
              <span className="flex items-center gap-1 text-[#00D9F5]">
                <Wifi className="h-3 w-3" /> {wsStatus.toUpperCase()}
              </span>
              <span className="text-[#8BA4B3]">
                {typeof dlKbps === "number" ? `${dlKbps.toFixed(0)} KB/s` : "N/A"}
              </span>
            </div>
            <div className="hud-ruler-x mt-1.5 h-1.5 w-full opacity-60" />
          </div>
        )}
      </aside>

      {/* Mobile & Tablet Slide-Over Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-black/80 backdrop-blur-xs lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation Drawer"
        >
          <aside className="hud-glass flex h-full w-72 max-w-[85vw] flex-col overflow-y-auto p-4">
            <div className="mb-4 flex items-center justify-between border-b border-[#263944] pb-2">
              <span className="font-hud text-xs tracking-[0.2em] text-[#00D9F5] uppercase">AETHER MATRIX</span>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="rounded-[2px] border border-[#263944] p-1 text-[#8BA4B3] hover:border-[#00D9F5] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4">
              {GROUPS.map((group) => {
                const items = ALL_MODULES.filter((m) => m.group === group);
                return (
                  <div key={group} className="space-y-1">
                    <p className="font-mono-tech px-1 text-[10px] tracking-[0.18em] text-[#506471] uppercase">
                      {group}
                    </p>
                    <NavGroupList
                      items={items}
                      activeModule={activeModule}
                      collapsed={false}
                      onSelect={(id) => {
                        onSelect(id);
                        onCloseMobile();
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </aside>
          <button
            type="button"
            aria-label="Dismiss drawer overlay"
            className="flex-1 cursor-default"
            onClick={onCloseMobile}
          />
        </div>
      )}
    </>
  );
}
