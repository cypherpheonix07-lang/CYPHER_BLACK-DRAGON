export interface OrgNodeAgent {
  slug: string;
  name: string;
  specialist_role: string;
  status: string;
  is_enabled: boolean;
}

export function AgentOrgTree({
  agents,
  selectedSlug,
  onSelect,
}: {
  agents: OrgNodeAgent[];
  selectedSlug: string;
  onSelect: (slug: string) => void;
}) {
  const lead = agents.find((a) => a.slug === "personal_assistant") ?? agents[0];
  const specialists = agents.filter((a) => a.slug !== lead?.slug);
  const topRow = specialists.slice(0, 3);
  const bottomRow = specialists.slice(3, 6);

  if (!lead) {
    return (
      <div className="aether-mono py-4 text-center text-xs" style={{ color: "var(--os-text-muted)" }}>
        No registered agents available.
      </div>
    );
  }

  const renderNode = (node: OrgNodeAgent) => {
    const selected = node.slug === selectedSlug;
    const isNeeds = node.status === "awaiting_approval" || node.status === "NEEDS YOU";
    return (
      <button
        key={node.slug}
        type="button"
        onClick={() => onSelect(node.slug)}
        className="aether-os-focus border px-2 py-2 text-center transition"
        style={{
          borderColor: selected ? "rgb(var(--os-accent-rgb))" : "rgb(var(--os-border-rgb) / 0.25)",
          backgroundColor: selected ? "rgb(var(--os-accent-rgb) / 0.14)" : "var(--os-bg-canvas)",
        }}
      >
        <div
          className="aether-mono truncate text-[10px] font-semibold uppercase"
          style={{ color: selected ? "rgb(var(--os-accent-rgb))" : "var(--os-text-primary)" }}
        >
          {node.specialist_role !== "SPECIALIST" ? node.specialist_role : node.name.split(" ")[0]}
        </div>
        <div
          className="aether-mono mt-0.5 text-[8.5px] uppercase"
          style={{ color: isNeeds ? "rgb(var(--os-warn-rgb))" : "rgb(var(--os-accent-rgb) / 0.85)" }}
        >
          {node.is_enabled ? node.status : "PAUSED"}
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-4 py-1">
      <div className="flex justify-center">
        <div className="w-40">{renderNode(lead)}</div>
      </div>

      <div className="relative pt-2">
        <div
          aria-hidden="true"
          className="mx-auto mb-2 h-3 w-px"
          style={{ backgroundColor: "rgb(var(--os-border-rgb) / 0.35)" }}
        />
        <div className="grid grid-cols-3 gap-2">{topRow.map(renderNode)}</div>
      </div>

      {bottomRow.length > 0 && (
        <div className="grid grid-cols-3 gap-2">{bottomRow.map(renderNode)}</div>
      )}

      <div className="aether-mono pt-1 text-center text-[9.5px] tracking-wider" style={{ color: "var(--os-text-muted)" }}>
        CORE ROUTES WORK. SPECIALISTS EXECUTE.
      </div>
    </div>
  );
}
