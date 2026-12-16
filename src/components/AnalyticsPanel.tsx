import { Bar, BarChart, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { calculateAge } from "@/lib/priorityScoring";

const COLORS = ["#B84A00", "#B23A48", "#FF9F2E", "#6B5F45"];
type Item = { name: string; value: number };

const donut = (data: Item[], offset = 0) => (
  <PieChart>
    <Pie data={data} dataKey="value" nameKey="name" innerRadius={32} outerRadius={55} label>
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
  return (
    <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {["eligibility", "age", "assistance"].map((key) => [key, views[key]] as const).map(([key, v]) => (
        <div key={key} className="glass-card p-4 space-y-2">
          <h2 className="text-sm font-semibold text-foreground">{v.label}</h2>
          {v.data.every((d) => !d.value) ? (
            <p className="text-sm text-muted-foreground text-center h-[190px] flex items-center justify-center">No data yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={190}>
              {v.type === "donut" ? donut(v.data) : bars(v.data, "#CC5C04")}
            </ResponsiveContainer>
          )}
        </div>
      ))}
    </section>
  );
}
