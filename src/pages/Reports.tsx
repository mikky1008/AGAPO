import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FileText, Download, Trophy, UserSearch, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { calculateAge } from "@/lib/priorityScoring";
import { generateReportPdf, loadPhoto, type Signatory } from "@/lib/pdfReport";
import ReportAnalytics from "@/components/ReportAnalytics";
import ReportSignatoryDialog from "@/components/ReportSignatoryDialog";
import {
  buildAssistanceReport,
  buildIndividualReport,
  buildNcscReport,
  buildNcscRows,
  buildSeniorsReport,
  php,
  type PayoutRow,
} from "@/lib/reportBuilders";

type Job =
  | { kind: "seniors"; filter: "All" | "Male" | "Female" | "Eligible" | "Ineligible" }
  | { kind: "assistance"; status: "All" | "Completed" | "Pending" }
  | { kind: "ncsc"; status: "All" | "Paid" | "Pending" }
  | { kind: "individual"; seniorId: string };

const Reports = () => {
  const { toast } = useToast();
  const [job, setJob] = useState<Job | null>(null);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<any>(null);

  const { data: seniors = [] } = useQuery({
    queryKey: ["seniors"],
    queryFn: async () => {
      const { data, error } = await supabase.from("seniors").select("*").is("deleted_at", null);
      if (error) throw error;
      return data as any[];
    },
  });

  const { data: records = [] } = useQuery({
    queryKey: ["assistance_records"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("assistance_records")
        .select("*, seniors(first_name, last_name)")
        .is("deleted_at", null);
      if (error) throw error;
      return data as any[];
    },
  });

  const { data: payouts = [] } = useQuery({
    queryKey: ["ncsc_payouts"],
    queryFn: async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any).from("ncsc_payouts").select("*");
      if (error) throw error;
      return (data ?? []) as PayoutRow[];
    },
  });

  // ── counts shown on the buttons ──
  const male = seniors.filter((s) => s.gender === "Male").length;
  const female = seniors.filter((s) => s.gender === "Female").length;
  const completed = records.filter((r) => r.status === "Completed").length;
  const uncompleted = records.filter((r) => r.status === "Pending").length;
  const ncscRows = buildNcscRows(seniors, payouts);
  const ncscPaid = ncscRows.filter((r) => r.status === "Paid").length;
  const ncscPending = ncscRows.filter((r) => r.status === "Pending").length;

  const totalAid = records.reduce((sum, r) => sum + Number(r.amount), 0);
  const byType = records.reduce((acc: Record<string, number>, r) => {
    acc[r.type] = (acc[r.type] || 0) + Number(r.amount);
    return acc;
  }, {});
  const ncscEligible = seniors.filter((s) => calculateAge(s.birth_date) >= 80);
  const totalNcscPaid = payouts.reduce((sum, p) => sum + Number(p.amount), 0);

  // ── individual search ──
  const matches =
    query.trim().length > 0 && !picked
      ? seniors
          .filter((s) => `${s.first_name} ${s.last_name} ${s.last_name} ${s.first_name}`.toLowerCase().includes(query.trim().toLowerCase()))
          .slice(0, 8)
      : [];

  // ── run a download once the signatories are confirmed ──
  const run = async (signatory: Signatory) => {
    if (!job) return;
    try {
      let built;
      if (job.kind === "seniors") built = buildSeniorsReport(seniors, job.filter);
      else if (job.kind === "assistance") built = buildAssistanceReport(records, job.status);
      else if (job.kind === "ncsc") built = buildNcscReport(seniors, payouts, job.status);
      else {
        const s = seniors.find((x) => x.id === job.seniorId);
        if (!s) throw new Error("Senior not found");
        built = buildIndividualReport(s, records, payouts, await loadPhoto(s.photo));
      }
      if (built.count === 0) {
        toast({ title: "Nothing to export", description: "There are no records for this report yet." });
        setJob(null);
        return;
      }
      await generateReportPdf({ ...built.options, signatory });
      toast({ title: "PDF downloaded", description: built.options.fileName });
      setJob(null);
    } catch (e: any) {
      toast({ title: "Could not create PDF", description: e?.message ?? "Unknown error", variant: "destructive" });
    }
  };

  const PdfButton = ({ label, count, onClick }: { label: string; count: number; onClick: () => void }) => (
    <Button variant="outline" className="flex-1 px-3" onClick={onClick}>
      <Download className="w-4 h-4 mr-2" /> {label} <span className="ml-1.5 text-muted-foreground">({count})</span>
    </Button>
  );

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="page-title">Reports</h1>
        <p className="page-subtitle">Generate and download official PDF reports</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Senior Citizens Report */}
        <div className="stat-card space-y-4">
          <div className="flex items-center gap-3">
            <FileText className="w-5 h-5 text-primary" />
            <h2 className="text-base font-semibold text-foreground" style={{ fontFamily: "Sora, sans-serif" }}>Senior Citizens Report</h2>
          </div>
          <div className="space-y-2 text-sm">
            <p className="text-muted-foreground">Total Registered: <span className="font-semibold text-foreground">{seniors.length}</span></p>
            <p className="text-muted-foreground">Male: <span className="font-semibold text-foreground">{male}</span></p>
            <p className="text-muted-foreground">Female: <span className="font-semibold text-foreground">{female}</span></p>
            <p className="text-muted-foreground">Living Alone: <span className="font-semibold text-foreground">{seniors.filter((s) => s.living_status === "Living Alone" || s.living_alone).length}</span></p>
          </div>
          <div className="flex flex-wrap gap-2">
            <PdfButton label="Download All" count={seniors.length} onClick={() => setJob({ kind: "seniors", filter: "All" })} />
            <PdfButton label="Eligible" count={seniors.filter((s) => !s.financial_ineligible).length} onClick={() => setJob({ kind: "seniors", filter: "Eligible" })} />
            <PdfButton label="Not Eligible" count={seniors.filter((s) => s.financial_ineligible).length} onClick={() => setJob({ kind: "seniors", filter: "Ineligible" })} />
            <PdfButton label="Female" count={female} onClick={() => setJob({ kind: "seniors", filter: "Female" })} />
            <PdfButton label="Male" count={male} onClick={() => setJob({ kind: "seniors", filter: "Male" })} />
          </div>
        </div>

        {/* Assistance Report */}
        <div className="stat-card space-y-4">
          <div className="flex items-center gap-3">
            <FileText className="w-5 h-5 text-secondary" />
            <h2 className="text-base font-semibold text-foreground" style={{ fontFamily: "Sora, sans-serif" }}>Assistance Report</h2>
          </div>
          <div className="space-y-2 text-sm">
            <p className="text-muted-foreground">Total Records: <span className="font-semibold text-foreground">{records.length}</span></p>
            <p className="text-muted-foreground">Total Amount: <span className="font-semibold text-foreground">{php(totalAid)}</span></p>
            {Object.entries(byType).map(([type, amount]) => (
              <p key={type} className="text-muted-foreground">{type}: <span className="font-semibold text-foreground">{php(amount as number)}</span></p>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <PdfButton label="Download All" count={records.length} onClick={() => setJob({ kind: "assistance", status: "All" })} />
            <PdfButton label="Completed" count={completed} onClick={() => setJob({ kind: "assistance", status: "Completed" })} />
            <PdfButton label="Uncompleted" count={uncompleted} onClick={() => setJob({ kind: "assistance", status: "Pending" })} />
          </div>
        </div>

        {/* NCSC / ECA Report */}
        <div className="stat-card space-y-4">
          <div className="flex items-center gap-3">
            <Trophy className="w-5 h-5 text-amber-500" />
            <h2 className="text-base font-semibold text-foreground" style={{ fontFamily: "Sora, sans-serif" }}>NCSC / ECA Report</h2>
          </div>
          <div className="space-y-2 text-sm">
            <p className="text-muted-foreground">Eligible (80+): <span className="font-semibold text-foreground">{ncscEligible.length}</span></p>
            <p className="text-muted-foreground">Centenarians (100): <span className="font-semibold text-foreground">{ncscEligible.filter((s) => calculateAge(s.birth_date) >= 100).length}</span></p>
            <p className="text-muted-foreground">Total Disbursed: <span className="font-semibold text-foreground">{php(totalNcscPaid)}</span></p>
            <p className="text-muted-foreground">Pending Milestones: <span className="font-semibold text-amber-500">{ncscPending}</span></p>
          </div>
          <div className="flex flex-wrap gap-2">
            <PdfButton label="Download All" count={ncscRows.length} onClick={() => setJob({ kind: "ncsc", status: "All" })} />
            <PdfButton label="Paid" count={ncscPaid} onClick={() => setJob({ kind: "ncsc", status: "Paid" })} />
            <PdfButton label="Pending" count={ncscPending} onClick={() => setJob({ kind: "ncsc", status: "Pending" })} />
          </div>
        </div>
      </div>

      <ReportAnalytics seniors={seniors} records={records} paid={ncscPaid} pending={ncscPending} />

      {/* Individual record */}
      <div className="stat-card space-y-4 max-w-2xl">
        <div className="flex items-center gap-3">
          <UserSearch className="w-5 h-5 text-primary" />
          <h2 className="text-base font-semibold text-foreground" style={{ fontFamily: "Sora, sans-serif" }}>Individual Senior Record</h2>
        </div>
        <p className="text-sm text-muted-foreground">Search a senior citizen by name to download their full record as a PDF, including assistance received.</p>

        <div className="relative">
          <Input
            placeholder="Type a name…"
            value={picked ? `${picked.first_name} ${picked.last_name}` : query}
            onChange={(e) => { setPicked(null); setQuery(e.target.value); }}
            className="pr-9"
          />
          {(picked || query) && (
            <button
              type="button"
              aria-label="Clear"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              onClick={() => { setPicked(null); setQuery(""); }}
            >
              <X className="w-4 h-4" />
            </button>
          )}
          {matches.length > 0 && (
            <div className="absolute z-20 mt-1 w-full rounded-xl border border-border bg-popover shadow-lg overflow-hidden">
              {matches.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className="w-full text-left px-3 py-2 hover:bg-muted/60 transition-colors"
                  onClick={() => { setPicked(s); setQuery(""); }}
                >
                  <span className="text-sm font-medium text-foreground">{s.first_name} {s.last_name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {calculateAge(s.birth_date)} yrs · {s.address}
                  </span>
                </button>
              ))}
            </div>
          )}
          {query.trim() && !picked && matches.length === 0 && (
            <p className="text-xs text-muted-foreground mt-2">No senior found with that name.</p>
          )}
        </div>

        <Button disabled={!picked} onClick={() => picked && setJob({ kind: "individual", seniorId: picked.id })}>
          <Download className="w-4 h-4 mr-2" /> Download record PDF
        </Button>
      </div>

      <ReportSignatoryDialog
        open={!!job}
        onOpenChange={(o) => { if (!o) setJob(null); }}
        title="Download PDF report"
        onConfirm={run}
      />
    </div>
  );
};

export default Reports;
