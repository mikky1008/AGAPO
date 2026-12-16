import { Bar, BarChart, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { calculateAge } from "@/lib/priorityScoring";

const COLORS = ["#10b981", "#f59e0b", "#3b82f6", "#ec4899"];
type Item = { name: string; value: number };

const Card = ({ title, children }: { title: string; children: React.ReactElement }) => (
  <div className="stat-card space-y-2">
    <h3 className="text-sm font-semibold text-foreground">{title}</h3>
    <ResponsiveContainer width="100%" height={220}>{children}</ResponsiveContainer>
  </div>
);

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

export default function ReportAnalytics({ seniors, records, paid, pending }: {
  seniors: any[]; records: any[]; paid: number; pending: number;
}) {
  const count = (test: (s: any) => boolean) => seniors.filter(test).length;
  const ages = ([["60-69", 60, 69], ["70-79", 70, 79], ["80-89", 80, 89], ["90+", 90, 999]] as const).map(
    ([name, min, max]) => ({ name, value: count((s) => { const a = calculateAge(s.birth_date); return a >= min && a <= max; }) }),
  );
  const byType: Record<string, number> = {};
  records.forEach((r) => { byType[r.type] = (byType[r.type] || 0) + Number(r.amount || 0); });

  return (
    <section className="space-y-4">
      <h2 className="text-base font-semibold text-foreground">Analytics</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        <Card title="Eligibility">{donut([
          { name: "Eligible", value: count((s) => !s.financial_ineligible) },
          { name: "Not Eligible", value: count((s) => !!s.financial_ineligible) },
        ])}</Card>
        <Card title="Sex">{donut([
          { name: "Male", value: count((s) => s.gender === "Male") },
          { name: "Female", value: count((s) => s.gender === "Female") },
        ], 2)}</Card>
        <Card title="Age groups">{bars(ages, "#3b82f6")}</Card>
        <Card title="Assistance amount by type (PHP)">{bars(Object.entries(byType).map(([name, value]) => ({ name, value })), "#f59e0b")}</Card>
        <Card title="NCSC / ECA milestones">{donut([{ name: "Paid", value: paid }, { name: "Pending", value: pending }])}</Card>
      </div>
    </section>
  );
}
