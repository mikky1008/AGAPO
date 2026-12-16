import { calculateAge } from "@/lib/priorityScoring";
import type { Block, PhotoData, ReportOptions } from "@/lib/pdfReport";

/** Everything the report pages need to describe a report, without the signatories. */
export type BuiltReport = { options: Omit<ReportOptions, "signatory">; count: number };

export const NCSC_MILESTONES = [80, 85, 90, 95, 100];
export const NCSC_AMOUNTS: Record<number, number> = { 80: 10000, 85: 10000, 90: 10000, 95: 10000, 100: 100000 };

export type PayoutRow = {
  senior_id: string;
  milestone_age: number;
  amount: number;
  date_given: string;
  given_by: string;
  remarks?: string | null;
};

const INCOME_LABELS: Record<string, string> = {
  "0-10k": "PHP 0 - 10,000",
  "11-30k": "PHP 11,000 - 30,000",
  "31-50k": "PHP 31,000 - 50,000",
  "51-70k": "PHP 51,000 - 70,000",
  "71-90k": "PHP 71,000 - 90,000",
  "91k+": "PHP 91,000 and above",
};

// NOTE: jsPDF's built-in fonts cannot draw the peso sign, so amounts are written "PHP 1,000.00".
export const php = (n: number | string | null | undefined) =>
  `PHP ${Number(n || 0).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const fmtDate = (s?: string | null) => {
  if (!s) return "-";
  const d = new Date(s.length <= 10 ? `${s}T00:00:00` : s);
  return isNaN(d.getTime())
    ? s
    : d.toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
};

const stamp = () => new Date().toISOString().split("T")[0];
const fullName = (s: any) => `${s.last_name}, ${s.first_name}`;
const byLastName = (a: any, b: any) => fullName(a).localeCompare(fullName(b));

// ── Senior Citizens: one PDF per sex ─────────────────────────────────────────
export const buildSeniorsReport = (seniors: any[], filter: "All" | "Male" | "Female" | "Eligible" | "Ineligible"): BuiltReport => {
  const list = seniors
    .filter((s) =>
      filter === "All" ? true
      : filter === "Eligible" ? !s.financial_ineligible
      : filter === "Ineligible" ? !!s.financial_ineligible
      : s.gender === filter)
    .sort(byLastName);
  const ineligible = list.filter((s) => s.financial_ineligible).length;
  return {
    count: list.length,
    options: {
      title: `Senior Citizens Report - ${filter}`,
      orientation: "landscape",
      summary: [
        `Total senior citizens: ${list.length}     Eligible for financial aid: ${list.length - ineligible}     Ineligible: ${ineligible}`,
      ],
      blocks: ([
        ["Eligible", list.filter((s) => !s.financial_ineligible)],
        ["Not Eligible", list.filter((s) => s.financial_ineligible)],
      ] as [string, any[]][])
        .filter(([, group]) => group.length > 0)
        .map(([label, group]): Block => ({
          type: "table",
          heading: `${label} (${group.length})`,
          head: ["No.", "Name", "Age", "Birth Date", "Address", "Contact", "Income", "Living Status", "Financial Aid"],
          body: group.map((s, i) => [
            i + 1,
            fullName(s),
            calculateAge(s.birth_date),
            fmtDate(s.birth_date),
            s.address || "-",
            s.contact_number || "-",
            INCOME_LABELS[s.income_level] ?? (s.income_level || "-"),
            s.living_status || "-",
            s.financial_ineligible ? "Ineligible" : "Eligible",
          ]),
          statusColumn: 8,
          columnStyles: { 0: { cellWidth: 10 } },
        })),
      fileName: `Senior_Citizens_${filter}_${stamp()}.pdf`,
    },
  };
};

// ── Assistance: completed vs uncompleted (Pending) releases ──────────────────
export const buildAssistanceReport = (records: any[], status: "All" | "Completed" | "Pending"): BuiltReport => {
  const list = records
    .filter((r) => status === "All" || r.status === status)
    .sort((a, b) => String(b.date_given).localeCompare(String(a.date_given)));
  const total = list.reduce((sum, r) => sum + Number(r.amount || 0), 0);
  const label = status === "All" ? "All Releases" : status === "Completed" ? "Completed Releases" : "Uncompleted Releases";
  return {
    count: list.length,
    options: {
      title: `Assistance Records Report - ${label}`,
      orientation: "landscape",
      summary: [`Total records: ${list.length}     Total amount: ${php(total)}`],
      blocks: [["Completed", "Completed"], ["Pending", "Uncompleted"]]
        .map(([key, heading]) => [heading, list.filter((r) => r.status === key)] as const)
        .filter(([, group]) => group.length > 0)
        .map(([heading, group]): Block => ({
          type: "table",
          heading: `${heading} (${group.length})`,
          head: ["No.", "Senior Citizen", "Type", "Description", "Amount", "Date", "Status", "Given By"],
          body: group.map((r, i) => [
            i + 1,
            r.seniors ? fullName(r.seniors) : "(removed record)",
            r.type,
            r.description || "-",
            php(r.amount),
            fmtDate(r.date_given),
            r.status,
            r.given_by || "-",
          ]),
          statusColumn: 6,
          columnStyles: { 0: { cellWidth: 10 } },
        })),
      fileName: `Assistance_${label.replace(" ", "_")}_${stamp()}.pdf`,
    },
  };
};

// ── NCSC / ECA: paid vs pending ──────────────────────────────────────────────
export const buildNcscRows = (seniors: any[], payouts: PayoutRow[]) => {
  const rows: { senior: any; age: number; milestone: number; payout?: PayoutRow; status: "Paid" | "Pending" }[] = [];
  seniors
    .map((s) => ({ s, age: calculateAge(s.birth_date) }))
    .filter(({ age }) => age >= 80)
    .sort((a, b) => b.age - a.age || byLastName(a.s, b.s))
    .forEach(({ s, age }) => {
      NCSC_MILESTONES.filter((m) => age >= m).forEach((m) => {
        const payout = payouts.find((p) => p.senior_id === s.id && p.milestone_age === m);
        rows.push({ senior: s, age, milestone: m, payout, status: payout ? "Paid" : "Pending" });
      });
    });
  return rows;
};

export const buildNcscReport = (seniors: any[], payouts: PayoutRow[], status: "All" | "Paid" | "Pending"): BuiltReport => {
  const all = buildNcscRows(seniors, payouts);
  const list = all.filter((r) => status === "All" || r.status === status);
  const eligibleSeniors = new Set(all.map((r) => r.senior.id)).size;
  const total = list.reduce((sum, r) => sum + Number(r.payout?.amount ?? NCSC_AMOUNTS[r.milestone]), 0);
  return {
    count: list.length,
    options: {
      title: `NCSC / ECA Progressive Payout Report - ${status}`,
      orientation: "landscape",
      summary: [
        `Total eligible seniors (80+): ${eligibleSeniors}     ${status} milestones: ${list.length}     ${status === "Paid" ? "Total disbursed" : status === "Pending" ? "Total pending" : "Total (paid and pending)"}: ${php(total)}`,
      ],
      blocks: [["Paid", "Paid"], ["Pending", "Pending"]]
        .map(([key, heading]) => [heading, list.filter((r) => r.status === key)] as const)
        .filter(([, group]) => group.length > 0)
        .map(([heading, group]): Block => ({
          type: "table",
          heading: `${heading} (${group.length})`,
          head: ["Name", "Age", "Milestone", "Amount", "Date Given", "Given By", "Remarks", "Status"],
          body: group.map((r) => [
            fullName(r.senior),
            r.age,
            r.milestone === 100 ? "100 (Centenarian)" : String(r.milestone),
            php(r.payout?.amount ?? NCSC_AMOUNTS[r.milestone]),
            fmtDate(r.payout?.date_given),
            r.payout?.given_by || "-",
            r.payout?.remarks || "-",
            r.status,
          ]),
          statusColumn: 7,
        })),
      fileName: `NCSC_ECA_${status}_Report_${stamp()}.pdf`,
    },
  };
};

// ── Individual senior record ─────────────────────────────────────────────────
export const buildIndividualReport = (
  senior: any,
  records: any[],
  payouts: PayoutRow[],
  photo: PhotoData | null,
): BuiltReport => {
  const age = calculateAge(senior.birth_date);
  const mine = records
    .filter((r) => r.senior_id === senior.id)
    .sort((a, b) => String(b.date_given).localeCompare(String(a.date_given)));
  const myPayouts = payouts.filter((p) => p.senior_id === senior.id);

  const blocks: Block[] = [
    {
      type: "kv",
      heading: "Personal Information",
      image: photo,
      rows: [
        ["Full name", `${senior.first_name} ${senior.last_name}`],
        ["Sex", senior.gender || "-"],
        ["Birth date", fmtDate(senior.birth_date)],
        ["Age", String(age)],
        ["Address", senior.address || "-"],
        ["Contact number", senior.contact_number || "-"],
        ["Emergency contact", senior.emergency_contact || "-"],
        ["Date registered", fmtDate(senior.registered_date)],
      ],
    },
    {
      type: "kv",
      heading: "Household and Income",
      rows: [
        ["Living status", senior.living_status || "-"],
        ["Marital status", senior.marital_status || "-"],
        ["Employment status", senior.employment_status || "-"],
        ["Income level", INCOME_LABELS[senior.income_level] ?? (senior.income_level || "-")],
      ],
    },
    {
      type: "kv",
      heading: "Health",
      rows: [
        ["Health status", senior.health_status || "-"],
        ["Illnesses", senior.illnesses?.length ? senior.illnesses.join(", ") : "None recorded"],
        ["Illness severity", senior.illness_severity || "-"],
        ["Priority level", senior.priority_level || "-"],
      ],
    },
    {
      type: "kv",
      heading: "Financial Aid Eligibility",
      rows: [
        ["Status", senior.financial_ineligible ? "Ineligible" : "Eligible"],
        ...(senior.financial_ineligible ? ([["Reason", senior.ineligibility_reason || "-"]] as [string, string][]) : []),
      ],
    },
    {
      type: "table",
      heading: `Assistance Received (${mine.length})`,
      head: ["Date", "Type", "Description", "Amount", "Status", "Given By"],
      body: mine.map((r) => [fmtDate(r.date_given), r.type, r.description || "-", php(r.amount), r.status, r.given_by || "-"]),
      statusColumn: 4,
      emptyText: "No assistance recorded yet.",
    },
  ];

  if (age >= 80) {
    blocks.push({
      type: "table",
      heading: "NCSC / ECA Milestones",
      head: ["Milestone", "Amount", "Date Given", "Given By", "Status"],
      body: NCSC_MILESTONES.filter((m) => age >= m).map((m) => {
        const p = myPayouts.find((x) => x.milestone_age === m);
        return [m === 100 ? "100 (Centenarian)" : String(m), php(p?.amount ?? NCSC_AMOUNTS[m]), fmtDate(p?.date_given), p?.given_by || "-", p ? "Paid" : "Pending"];
      }),
      statusColumn: 4,
    });
  }

  const safe = `${senior.last_name}_${senior.first_name}`.replace(/[^A-Za-z0-9_-]+/g, "_");
  return {
    count: 1,
    options: {
      title: "Senior Citizen Individual Record",
      orientation: "portrait",
      blocks,
      fileName: `Senior_Record_${safe}_${stamp()}.pdf`,
    },
  };
};
