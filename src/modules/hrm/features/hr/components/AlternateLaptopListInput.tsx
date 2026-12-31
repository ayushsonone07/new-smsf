import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";

export interface AlternateLaptopRow {
  serial: string;
  type: string;
}

export function parseAlternateLaptopEntries(raw?: string | null): AlternateLaptopRow[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(/[,;/\n]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const openIdx = part.lastIndexOf("(");
      if (openIdx > 0 && part.endsWith(")")) {
        return {
          serial: part.slice(0, openIdx).trim(),
          type: part.slice(openIdx + 1, -1).trim(),
        };
      }
      return { serial: part, type: "" };
    })
    .filter((row) => row.serial.length > 0);
}

export function serializeAlternateLaptopEntries(rows: AlternateLaptopRow[]): string {
  return rows
    .map((r) => {
      const serial = r.serial.trim();
      const type = r.type.trim();
      if (!serial) return "";
      return type ? `${serial} (${type})` : serial;
    })
    .filter(Boolean)
    .join(", ");
}

interface AlternateLaptopListInputProps {
  value: string;
  onChange: (nextValue: string) => void;
  disabled?: boolean;
  compact?: boolean;
}

export function AlternateLaptopListInput({
  value,
  onChange,
  disabled = false,
  compact = false,
}: AlternateLaptopListInputProps) {
  const [rows, setRows] = useState<AlternateLaptopRow[]>(() =>
    parseAlternateLaptopEntries(value)
  );

  useEffect(() => {
    const serialized = serializeAlternateLaptopEntries(rows);
    const externalParsed = serializeAlternateLaptopEntries(
      parseAlternateLaptopEntries(value)
    );
    if (serialized !== externalParsed) {
      setRows(parseAlternateLaptopEntries(value));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const commit = (nextRows: AlternateLaptopRow[]) => {
    setRows(nextRows);
    onChange(serializeAlternateLaptopEntries(nextRows));
  };

  const handleAdd = () => {
    commit([...rows, { serial: "", type: "" }]);
  };

  const handleRemove = (index: number) => {
    commit(rows.filter((_, idx) => idx !== index));
  };

  const handleUpdate = (
    index: number,
    field: "serial" | "type",
    val: string
  ) => {
    const nextRows = rows.map((row, idx) =>
      idx === index ? { ...row, [field]: val } : row
    );
    commit(nextRows);
  };

  return (
    <div className="space-y-2">
      {rows.map((row, index) => (
        <div key={index} className="flex items-center gap-2">
          <input
            type="text"
            value={row.serial}
            onChange={(e) => handleUpdate(index, "serial", e.target.value)}
            placeholder="Serial e.g. LPT-102"
            disabled={disabled}
            className={
              compact
                ? "h-9 w-full rounded-lg border border-border bg-surface px-2.5 font-mono text-xs text-foreground focus:border-primary focus:outline-none"
                : "h-10 w-full rounded-xl border border-border bg-card px-3 font-mono text-sm text-foreground shadow-2xs focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
            }
          />
          <input
            type="text"
            value={row.type}
            onChange={(e) => handleUpdate(index, "type", e.target.value)}
            placeholder="Type e.g. MacBook / Dell"
            disabled={disabled}
            className={
              compact
                ? "h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
                : "h-10 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground shadow-2xs focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
            }
          />
          <button
            type="button"
            onClick={() => handleRemove(index)}
            disabled={disabled}
            title="Remove alternate laptop"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}

      <button
        type="button"
        onClick={handleAdd}
        disabled={disabled}
        className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-border bg-surface-muted/60 px-3 py-1.5 text-xs font-semibold text-foreground transition hover:border-primary/50 hover:bg-surface-hover disabled:opacity-50"
      >
        <Plus className="h-3.5 w-3.5 text-primary" />
        Add Alternate Laptop
      </button>
    </div>
  );
}
