import { useState } from "react";
import { Input } from "@/components/ui/input";
import { X } from "lucide-react";

type Senior = { id: string; first_name: string; last_name: string; financial_ineligible?: boolean | null };

/** Type-to-search senior selector. */
const SeniorPicker = ({ seniors, value, onChange }: { seniors: Senior[]; value: string; onChange: (id: string) => void }) => {
  const [query, setQuery] = useState("");
  const selected = seniors.find((s) => s.id === value);
  const words = query.toLowerCase().split(/[\s,]+/).filter(Boolean);
  const matches = seniors
    .filter((s) => words.every((w) => `${s.first_name} ${s.last_name}`.toLowerCase().includes(w)))
    .sort((a, b) => a.last_name.localeCompare(b.last_name));

  if (selected) {
    return (
      <div className="flex items-center justify-between h-10 px-3 rounded-md border border-input text-sm">
        <span>{selected.first_name} {selected.last_name}</span>
        <button type="button" aria-label="Change senior" onClick={() => { onChange(""); setQuery(""); }}>
          <X className="w-4 h-4 text-muted-foreground" />
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <Input
        aria-label="Search senior by name"
        placeholder="Type a name to search…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
      />
      <div className="max-h-40 overflow-y-auto rounded-md border border-border">
        {matches.map((s) => (
          <button key={s.id} type="button" className="w-full text-left px-3 py-2 text-sm hover:bg-muted/60" onClick={() => onChange(s.id)}>
            {s.first_name} {s.last_name}
            {s.financial_ineligible && <span className="ml-2 text-xs text-amber-500">Ineligible for financial aid</span>}
          </button>
        ))}
        {matches.length === 0 && <p className="px-3 py-2 text-sm text-muted-foreground">No senior found.</p>}
      </div>
    </div>
  );
};

export default SeniorPicker;
