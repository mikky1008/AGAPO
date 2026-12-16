import { Bar, BarChart, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { calculateAge } from "@/lib/priorityScoring";

const COLORS = ["#10b981", "#f59e0b", "#3b82f6", "#ec4899"];
type Item = { name: string; value: number };

const donut = (data: Item[], offset = 0) => (
  <PieChart>
    <Pie data={data} dataKey="value" nameKey="name" innerRadius={45} outerRadius={75} label>
      {data.map((d, i) => <Cell key={d.name} fill={COLORS[(i + offset) % COLORS.length]} />)}
    </Pie>
    <Tooltip />
    <Legend />
  </PieChart>
);

const bars = (data: Item[], color: string) => (
  <BarChart data={data}>
    <XAxis dataKey="name" fontSize={12} />
    <YAxis allowDecimals={false} fontSize={12} width={45} />
    <Tooltip cursor={{ fillOpacity: 0.1 }} />
    <Bar dataKey="value" name="Total" fill={color} radius={[6, 6, 0, 0]} />
  </BarChart>
);

export default function AnalyticsPanel({ seniors, records, ncsc }: {
  seniors: any[]; records: any[]; ncsc: { status: "Paid" | "Pending" }[];
}) {
  const [view, setView] = useState("eligibility");
  const count = (test: (s: any) => boolean) => seniors.filter(test).length;
  const ages = ([["60-69", 60, 69], ["70-79", 70, 79], ["80-89", 80, 89], ["90+", 90, 999]] as const).map(
    ([name, min, max]) => ({ name, value: count((s) => { const a = calculateAge(s.birth_date); return a >= min && a <= max; }) }),
  );
  const byType: Record<string, number> = {};
  records.forEach((r) => { byType[r.type] = (byType[r.type] || 0) + Number(r.amount || 0); });

  const living: Record<string, number> = {};
  seniors.forEach((s) => { const k = s.living_status || "Not set"; living[k] = (living[k] || 0) + 1; });
  const toItems = (o: Record<string, number>) => Object.entries(o).map(([name, value]) => ({ name, value }));

  const views: Record<string, { label: string; data: Item[]; type: "donut" | "bar" }> = {
    eligibility: { label: "Financial aid eligibility", type: "donut", data: [
      { name: "Eligible", value: count((s) => !s.financial_ineligible) },
      { name: "Not Eligible", value: count((s) => !!s.financial_ineligible) },
    ] },
    sex: { label: "Sex", type: "donut", data: [
      { name: "Male", value: count((s) => s.gender === "Male") },
      { name: "Female", value: count((s) => s.gender === "Female") },
    ] },
    age: { label: "Age groups", type: "bar", data: ages },
    living: { label: "Living status", type: "bar", data: toItems(living) },
    assistance: { label: "Assistance amount by type (PHP)", type: "bar", data: toItems(byType) },
    ncsc: { label: "NCSC / ECA milestones", type: "donut", data: [
      { name: "Released", value: ncsc.filter((r) => r.status === "Paid").length },
      { name: "Pending", value: ncsc.filter((r) => r.status === "Pending").length },
    ] },
  };
  const current = views[view];
  const empty = current.data.every((d) => !d.value);

  return (
    <div className="glass-card p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-foreground">Analytics</h2>
        <Select value={view} onValueChange={setView}>
          <SelectTrigger className="w-full sm:w-72" aria-label="Choose analytics"><SelectValue /></SelectTrigger>
          <SelectContent>
            {Object.entries(views).map(([key, v]) => <SelectItem key={key} value={key}>{v.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      {empty ? (
        <p className="text-sm text-muted-foreground text-center py-16">No data yet.</p>
      ) : (
        <ResponsiveContainer width="100%" height={280}>
          {current.type === "donut" ? donut(current.data) : bars(current.data, "#f59e0b")}
        </ResponsiveContainer>
      )}
    </div>
  );
}
