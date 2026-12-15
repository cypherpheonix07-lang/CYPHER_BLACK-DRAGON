import { useState } from "react";
import {
  flexRender,
  useTable,
  type ColumnDef,
  type RowData,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowUpDown } from "lucide-react";
import { osTableFeatures, type OsTableFeatures } from "./osTableFeatures";

export function OsDataTable<TData extends RowData>({
  data,
  columns,
  emptyLabel = "No records recorded yet.",
  initialSorting = [],
}: {
  data: TData[];
  columns: ColumnDef<OsTableFeatures, TData, unknown>[];
  emptyLabel?: string;
  initialSorting?: SortingState;
}) {
  const [sorting, setSorting] = useState<SortingState>(initialSorting);

  const table = useTable({
    features: osTableFeatures,
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
  });

  if (data.length === 0) {
    return (
      <div
        className="aether-mono py-6 text-center text-xs"
        style={{ color: "var(--os-text-muted)" }}
      >
        {emptyLabel}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-xs">
        <thead>
          {table.getHeaderGroups().map((hg) => (
            <tr
              key={hg.id}
              style={{
                borderBottom: "1px solid rgb(var(--os-border-rgb) / 0.22)",
              }}
            >
              {hg.headers.map((header) => {
                const canSort = header.column.getCanSort();
                return (
                  <th key={header.id} className="py-2 pr-3 font-normal">
                    {header.isPlaceholder ? null : canSort ? (
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className="aether-mono aether-os-focus inline-flex items-center gap-1 text-[10px] tracking-wider uppercase"
                        style={{ color: "var(--os-text-muted)" }}
                      >
                        {flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )}
                        <ArrowUpDown className="h-3 w-3 opacity-60" />
                      </button>
                    ) : (
                      <span
                        className="aether-mono text-[10px] tracking-wider uppercase"
                        style={{ color: "var(--os-text-muted)" }}
                      >
                        {flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )}
                      </span>
                    )}
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => (
            <tr
              key={row.id}
              style={{
                borderBottom: "1px solid rgb(var(--os-border-rgb) / 0.1)",
              }}
            >
              {row.getAllCells().map((cell) => (
                <td
                  key={cell.id}
                  className="aether-mono py-2 pr-3 text-[11.5px]"
                >
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
