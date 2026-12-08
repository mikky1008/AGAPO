import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useUserRole } from "@/hooks/useUserRole";
import { Navigate } from "react-router-dom";
import { ScrollText, Clock } from "lucide-react";

type Performer = { full_name: string | null; role: string | null } | null;

// ── Plain-language helpers ──────────────────────────────────────────────────
const TABLE_LABELS: Record<string, string> = {
  seniors: "senior citizen record",
  assistance_records: "assistance record",
  profiles: "user account",
  user_roles: "user role",
};

const recordName = (log: any): string => {
  const d = log.new_data ?? log.old_data ?? {};
  switch (log.table_name) {
    case "seniors":
      return [d.first_name, d.last_name].filter(Boolean).join(" ");
    case "assistance_records":
      return [d.type, d.amount ? `₱${Number(d.amount).toLocaleString()}` : ""]
        .filter(Boolean)
        .join(" · ");
    case "profiles":
      return d.full_name ?? "";
    case "user_roles":
      return d.role ?? "";
    default:
      return "";
  }
};

const describe = (log: any) => {
  const label = TABLE_LABELS[log.table_name] ?? log.table_name;
  const name = recordName(log);
  let verb = "Updated";
  let tone: "add" | "edit" | "remove" = "edit";

  if (log.action === "INSERT") {
    verb = "Added";
    tone = "add";
  } else if (log.action === "DELETE") {
    verb = "Deleted";
    tone = "remove";
  } else if (log.action === "UPDATE") {
    const was = log.old_data?.deleted_at;
    const now = log.new_data?.deleted_at;
    if (!was && now) {
      verb = "Removed";
      tone = "remove";
    } else if (was && !now) {
      verb = "Restored";
      tone = "add";
    }
  }
  return { verb, label, name, tone };
};

const toneClass = {
  add: "bg-emerald-500/15 text-emerald-500 border border-emerald-500/30",
  edit: "bg-amber-500/15 text-amber-500 border border-amber-500/30",
  remove: "bg-red-500/15 text-red-400 border border-red-500/30",
};

const AgentLogs = () => {
  // ── ALL hooks before any conditional return ───────────────
  const { isAdmin, isLoading: roleLoading } = useUserRole();

  const { data: systemLogs = [], isLoading: sysLoading } = useQuery({
    queryKey: ["system_logs_recent"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("system_logs")
        .select("*, profiles!system_logs_performed_by_fkey(full_name, role)")
        .order("logged_at", { ascending: false })
        .limit(100);

      if (!error) return data ?? [];

      // Fallback: if the FK join fails, fetch logs and profiles separately
      const { data: rawLogs, error: rawError } = await supabase
        .from("system_logs")
        .select("*")
        .order("logged_at", { ascending: false })
        .limit(100);
      if (rawError) throw rawError;

      const performerIds = Array.from(
        new Set((rawLogs ?? []).map((log) => log.performed_by).filter(Boolean))
      ) as string[];

      let profilesById: Record<string, { full_name: string | null; role: string | null }> = {};
      if (performerIds.length > 0) {
        const { data: profilesData } = await supabase
          .from("profiles")
          .select("user_id, full_name, role")
          .in("user_id", performerIds);
        profilesById = Object.fromEntries(
          (profilesData ?? []).map((p) => [p.user_id, { full_name: p.full_name, role: p.role }])
        );
      }

      return (rawLogs ?? []).map((log) => ({
        ...log,
        profiles: log.performed_by ? profilesById[log.performed_by] ?? null : null,
      }));
    },
  });

  // ── Conditional returns AFTER all hooks ───────────────────
  if (roleLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <p className="text-sm text-muted-foreground">Checking permissions…</p>
      </div>
    );
  }

  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  const who = (log: any): { name: string; role: string | null } => {
    const p: Performer = log.profiles;
    if (p) return { name: p.full_name ?? "Unnamed user", role: p.role };
    return { name: log.performed_by ? "Unknown user" : "System (automatic)", role: null };
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-amber-500/10 flex items-center justify-center">
          <ScrollText className="w-5 h-5 text-amber-600" />
        </div>
        <div>
          <h1 className="page-title">Audit Log</h1>
          <p className="page-subtitle">Who changed what, and when</p>
        </div>
      </div>

      {sysLoading && <p className="text-sm text-muted-foreground py-4">Loading…</p>}

      {!sysLoading && systemLogs.length === 0 && (
        <div className="glass-card p-8 text-center">
          <p className="text-sm text-muted-foreground">No activity recorded yet.</p>
        </div>
      )}

      {systemLogs.length > 0 && (
        <div className="glass-table">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="text-left p-3 text-xs font-medium text-muted-foreground uppercase">Performed By</th>
                  <th className="text-left p-3 text-xs font-medium text-muted-foreground uppercase">Activity</th>
                  <th className="text-left p-3 text-xs font-medium text-muted-foreground uppercase">When</th>
                </tr>
              </thead>
              <tbody>
                {systemLogs.map((log: any) => {
                  const u = who(log);
                  const a = describe(log);
                  return (
                    <tr key={log.id} className="border-b border-border last:border-0 hover:bg-muted/30 transition-colors">
                      {/* Who */}
                      <td className="p-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-bold shrink-0">
                            {u.name.charAt(0).toUpperCase()}
                          </div>
                          <span className="text-sm font-medium text-foreground">{u.name}</span>
                        </div>
                      </td>

                      {/* What */}
                      <td className="p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${toneClass[a.tone]}`}>
                            {a.verb}
                          </span>
                          <span className="text-sm text-foreground">
                            {a.label}
                            {a.name && <span className="font-medium">: {a.name}</span>}
                          </span>
                        </div>
                      </td>

                      {/* When */}
                      <td className="p-3 text-xs text-muted-foreground whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          <Clock className="w-3 h-3 opacity-50" />
                          {new Date(log.logged_at).toLocaleString()}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default AgentLogs;
