import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { ModuleId } from "../types/aether";
import { ALL_MODULES, type ModuleNavItem } from "./TacticalDock";

interface SidebarNavProps {
  activeModule: ModuleId;
  collapsed: boolean;
  mobileOpen: boolean;
  onSelect: (id: ModuleId) => void;
  onToggleCollapsed: () => void;
  onCloseMobile: () => void;
}

const GROUPS = [
  "Core",
  "Intelligence",
  "Multimodal",
  "Sentinel",
  "Ecosystem",
  "Connect",
  "Operations",
  "Diagnostics",
  "System",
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
            className={`group flex w-full items-center gap-2.5 rounded px-2.5 py-2 text-left text-xs transition ${
              active
                ? "border border-[#00E5FF]/50 bg-[#00E5FF]/15 text-[#00E5FF] shadow-[0_0_14px_rgba(0,229,255,0.16)]"
                : "border border-transparent text-[#8DA6B8] hover:border-[#00E5FF]/20 hover:bg-[#0B1420]/80 hover:text-[#EAF7FF]"
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            {!collapsed && <span className="font-mono-tech truncate text-[11px]">{item.label}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function SidebarNav({
  activeModule,
  collapsed,
  mobileOpen,
  onSelect,
  onToggleCollapsed,
  onCloseMobile,
}: SidebarNavProps) {
  return (
    <>
      {/* Desktop collapsible sidebar (Ref 05 left slanted rail evolution) */}
      <aside
        aria-label="Primary Module Navigation"
        className={`hud-glass sticky top-3 hidden h-[calc(100vh-5.5rem)] shrink-0 flex-col justify-between overflow-y-auto rounded p-2.5 transition-all duration-200 lg:flex ${
          collapsed ? "w-[68px]" : "w-[228px]"
        }`}
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-[#00E5FF]/15 pb-2">
            {!collapsed && (
              <span className="font-hud text-[10px] tracking-[0.22em] text-[#00E5FF] uppercase">
                MODULES · 20
              </span>
            )}
            <button
              type="button"
              onClick={onToggleCollapsed}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="rounded border border-[#00E5FF]/25 p-1 text-[#8DA6B8] hover:border-[#00E5FF] hover:text-[#00E5FF]"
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
                  <p className="font-mono-tech px-1 text-[9px] tracking-[0.18em] text-[#5C7D93] uppercase">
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
      </aside>

      {/* Mobile & Tablet slide-over navigation drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex bg-black/75 backdrop-blur-xs lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation Drawer">
          <aside className="hud-glass flex h-full w-72 max-w-[85vw] flex-col overflow-y-auto p-4">
            <div className="mb-4 flex items-center justify-between border-b border-[#00E5FF]/20 pb-2">
              <span className="font-hud text-xs tracking-[0.2em] text-[#00E5FF] uppercase">AETHER MATRIX</span>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="rounded border border-[#00E5FF]/30 p-1 text-[#8DA6B8] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4">
              {GROUPS.map((group) => {
                const items = ALL_MODULES.filter((m) => m.group === group);
                return (
                  <div key={group} className="space-y-1">
                    <p className="font-mono-tech px-1 text-[10px] tracking-[0.18em] text-[#5C7D93] uppercase">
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
