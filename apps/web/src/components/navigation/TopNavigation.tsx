import React, { useEffect, useState } from "react";
import {
  Bell,
  ChevronDown,
  Command,
  Lock,
  LogOut,
  Menu,
  Shield,
} from "lucide-react";
import type { WsConnectionStatus } from "../../services/realtime/connectionManager";
import type { ModuleId, SentinelState } from "../../types/aether";
import { DataFreshnessBadge } from "../status/DataFreshnessBadge";
import { ALL_MODULES } from "../TacticalDock";

const TOP_TABS: Array<{ id: ModuleId; label: string }> = [
  { id: "command-centre", label: "Command Centre" },
  { id: "ai-models", label: "AI Providers" },
  { id: "api-testing-lab", label: "API Lab" },
  { id: "github-explorer", label: "GitHub Lab" },
  { id: "projects", label: "Projects" },
  { id: "automation", label: "Automation" },
  { id: "analytics", label: "Monitoring" },
  { id: "settings", label: "Settings" },
];

export interface TopNavigationProps {
  activeModule: ModuleId;
  onNavigate: (id: ModuleId) => void;
  onOpenMobileMenu: () => void;
  immersiveMode: boolean;
  onToggleImmersive: () => void;
  wsStatus: WsConnectionStatus;
  wsLastUpdatedAt: number | null;
  wsError: string | null;
  sentinel: SentinelState | null;
  unreadCount: number;
  onToggleNotifications: () => void;
  onToggleDrawer: () => void;
  onOpenCommandPalette: () => void;
  onLockNow: () => void;
  onLogout: () => void;
}

export function TopNavigation({
  activeModule,
  onNavigate,
  onOpenMobileMenu,
  immersiveMode,
  onToggleImmersive,
  wsStatus,
  wsLastUpdatedAt,
  wsError,
  sentinel,
  unreadCount,
  onToggleNotifications,
  onToggleDrawer,
  onOpenCommandPalette,
  onLockNow,
  onLogout,
}: TopNavigationProps) {
  const [dateNow, setDateNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setDateNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);

  const dayNum = String(dateNow.getDate()).padStart(2, "0");
  const monthShort = dateNow.toLocaleDateString([], { month: "short" }).toUpperCase();
  const weekdayShort = dateNow.toLocaleDateString([], { weekday: "short" }).toUpperCase();
  const activeMeta = ALL_MODULES.find((m) => m.id === activeModule) || ALL_MODULES[0];

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      onNavigate(TOP_TABS[(idx + 1) % TOP_TABS.length].id);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      onNavigate(TOP_TABS[(idx - 1 + TOP_TABS.length) % TOP_TABS.length].id);
    }
  };

  return (
    <header className="relative z-30 border-b border-[#263944] bg-[#090F16]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-4">
        {/* Top-Left System Emblem Chip (Image 3 aesthetic) */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open mobile navigation menu"
            className="rounded-[2px] border border-[#263944] bg-[#101820] p-1.5 text-[#00D9F5] hover:border-[#00D9F5] lg:hidden"
          >
            <Menu className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate("command-centre")}
            className="flex items-center gap-2.5 rounded-[2px] border border-[#263944] bg-[#101820] px-2.5 py-1 text-left transition hover:border-[#00D9F5]"
          >
            <span className="h-3 w-3 rotate-45 border border-[#00D9F5] bg-[#168BFF]/40 shadow-[0_0_8px_rgba(0,217,245,0.45)]" />
            <div>
              <div className="font-hud text-xs font-bold tracking-[0.2em] text-[#EAF7FC]">AETHER OS</div>
              <div className="font-mono-tech text-[8.5px] tracking-wider text-[#00D9F5]">
                VER 2.0 · {activeMeta.label.toUpperCase()}
              </div>
            </div>
          </button>
        </div>

        {/* Center Top Angled Horizontal Navigation Tabs (Region A) */}
        <nav
          aria-label="Top Module Navigation"
          className="hidden flex-wrap items-center gap-1 xl:flex"
        >
          {TOP_TABS.map((tab, idx) => {
            const active = activeModule === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => onNavigate(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`hud-slant-tab font-mono-tech border px-3 py-1.5 text-[10.5px] font-medium tracking-wider uppercase transition focus:ring-1 focus:ring-[#00D9F5] focus:outline-none ${
                  active
                    ? "border-[#00D9F5] bg-[#168BFF]/25 text-[#EAF7FC] shadow-[0_0_12px_rgba(0,217,245,0.2)]"
                    : "border-[#263944] bg-[#101820]/90 text-[#8BA4B3] hover:border-[#00D9F5]/60 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Top-Right Status Cluster + Oversized Date Readout */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onOpenCommandPalette}
            title="Open Command Palette (Ctrl+K)"
            aria-label="Open Command Palette"
            className="font-mono-tech hidden items-center gap-1 rounded-[2px] border border-[#263944] bg-[#101820] px-2 py-1 text-[10px] text-[#8BA4B3] hover:border-[#00D9F5] hover:text-white sm:flex"
          >
            <Command className="h-3 w-3 text-[#00D9F5]" /> CTRL+K
          </button>

          <button
            type="button"
            aria-pressed={immersiveMode}
            onClick={onToggleImmersive}
            className={`font-mono-tech rounded-[2px] border px-2 py-1 text-[10px] uppercase transition ${
              immersiveMode
                ? "border-[#00D9F5] bg-[#168BFF]/25 text-[#00D9F5]"
                : "border-[#263944] bg-[#101820] text-[#8BA4B3] hover:border-[#00D9F5]"
            }`}
          >
            {immersiveMode ? "IMMERSIVE 3D" : "STANDARD MODE"}
          </button>

          <DataFreshnessBadge
            source="LIVE BUS"
            lastUpdatedAt={wsLastUpdatedAt}
            connectionStatus={wsStatus}
            error={wsError}
          />

          {sentinel?.remaining_grace_seconds ? (
            <span className="font-mono-tech animate-pulse rounded-[2px] border border-[#FF515B] bg-[#FF515B]/20 px-2 py-1 text-[10px] text-[#FF8A91]">
              AUTO-LOCK {sentinel.remaining_grace_seconds.toFixed(1)}s
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate("security")}
              className="font-mono-tech hidden items-center gap-1 rounded-[2px] border border-[#263944] bg-[#101820] px-2 py-1 text-[10px] text-[#23D99A] hover:border-[#00D9F5] md:flex"
            >
              <Shield className="h-3 w-3" />
              {sentinel?.state || "SECURE"}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleNotifications}
            aria-label="Notifications and event feed"
            className="font-mono-tech relative flex items-center gap-1 rounded-[2px] border border-[#263944] bg-[#101820] px-2 py-1 text-[10px] text-[#00D9F5] hover:border-[#00D9F5]"
          >
            <Bell className="h-3.5 w-3.5" />
            {unreadCount > 0 && (
              <span className="rounded-full bg-[#F3B34C] px-1.5 text-[9px] font-bold text-[#05080D]">
                {unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleDrawer}
            className="font-mono-tech hidden items-center gap-1 rounded-[2px] border border-[#263944] bg-[#101820] px-2 py-1 text-[10px] text-[#00D9F5] hover:border-[#00D9F5] sm:flex"
          >
            MODULES ({ALL_MODULES.length}) <ChevronDown className="h-3 w-3" />
          </button>

          <button
            type="button"
            onClick={onLockNow}
            title="Lock Session Immediately"
            aria-label="Lock session immediately"
            className="font-mono-tech flex items-center gap-1 rounded-[2px] border border-[#F3B34C]/50 bg-[#F3B34C]/10 px-2 py-1 text-[10px] text-[#F3B34C] hover:bg-[#F3B34C]/20"
          >
            <Lock className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onLogout}
            title="Logout"
            aria-label="Logout"
            className="font-mono-tech flex items-center gap-1 rounded-[2px] border border-[#FF515B]/50 bg-[#FF515B]/10 px-2 py-1 text-[10px] text-[#FF8A91] hover:bg-[#FF515B]/20"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>

          {/* Image-3 Upper-Right Date Badge */}
          <div className="hidden items-center gap-1.5 rounded-[2px] border border-[#263944] bg-[#101820] px-2 py-0.5 md:flex">
            <span className="font-hud text-lg leading-none font-bold text-[#EAF7FC]">{dayNum}</span>
            <div className="font-mono-tech text-[8px] leading-tight">
              <div className="text-[#00D9F5]">{monthShort}</div>
              <div className="text-[#8BA4B3]">{weekdayShort}</div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
