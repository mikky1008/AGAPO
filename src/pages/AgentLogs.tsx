import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useUserRole } from "@/hooks/useUserRole";
import { Navigate } from "react-router-dom";
import { ScrollText, Clock, LogIn, LogOut, ShieldCheck, User } from "lucide-react";

// ── Plain-language helpers ──────────────────────────────────────────────────
const TABLE_LABELS: Record<string, string> = {
  seniors: "senior citizen record",
  assistance_records: "assistance record",
  profiles: "user account",
  user_roles: "access",
  auth: "session",
};

const recordName = (log: any, names: Record<string, string>): string => {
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
    case "user_roles": {
      const target = d.user_id ? names[d.user_id] : "";
      return [d.role ? `${d.role} role` : "", target ? `for ${target}` : ""]
        .filter(Boolean)
        .join(" ");
    }
    default:
      return "";
  }
};

const describe = (log: any, names: Record<string, string>) => {
  const label = TABLE_LABELS[log.table_name] ?? log.table_name;
  const name = recordName(log, names);
  let verb = "Updated";
  let tone: "add" | "edit" | "remove" | "auth" = "edit";

  if (log.action === "LOGIN") {
    return { verb: "Signed in", label: "", name: "", tone: "auth" as const };
  }
  if (log.action === "LOGOUT") {
    return { verb: "Signed out", label: "", name: "", tone: "auth" as const };
  }

  if (log.action === "INSERT") {
    verb = "Added";
    tone = "add";
  } else if (log.action === "DELETE") {
    verb = "Removed";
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
  return { verb, label, name, tone: tone as "add" | "edit" | "remove" | "auth" };
};

const toneClass = {
  add: "bg-emerald-500/15 text-emerald-500",
  edit: "bg-amber-500/15 text-amber-500",
  remove: "bg-red-500/15 text-red-400",
  auth: "bg-sky-500/15 text-sky-500",
};

const AgentLogs = () => {
  // ── ALL hooks before any conditional return ───────────────
  const { isAdmin, isLoading: roleLoading } = useUserRole();

  const { data: logData, isLoading: sysLoading } = useQuery({
    queryKey: ["system_logs_recent"],
    queryFn: async () => {
      const { data: logs, error } = await supabase
        .from("system_logs")
        .select("*")
        .order("logged_at", { ascending: false })
        .limit(200);
      if (error) throw error;

      // Collect everyone mentioned: who did it, and who it was done to
      const ids = new Set<string>();
      (logs ?? []).forEach((log: any) => {
        if (log.performed_by) ids.add(log.performed_by);
        const uid = (log.new_data ?? log.old_data)?.user_id;
        if (uid) ids.add(uid);
      });

      const names: Record<string, string> = {};
      const roles: Record<string, string> = {};
      if (ids.size > 0) {
        // Admin-only RPC: full name, falling back to email, so nobody shows as "Unknown"
        const { data: users } = await (supabase as any).rpc("list_all_users");
        (users ?? []).forEach((u: any) => {
          const label = (u.full_name ?? "").trim() || u.email;
          if (label) names[u.user_id] = label;
          if (u.role) roles[u.user_id] = u.role;
        });
        // Fallback for anyone the RPC didn't return
        const missing = Array.from(ids).filter((id) => !names[id]);
        if (missing.length > 0) {
          const { data: profs } = await supabase
            .from("profiles")
            .select("user_id, full_name")
            .in("user_id", missing);
          (profs ?? []).forEach((p: any) => {
            if (p.full_name) names[p.user_id] = p.full_name;
          });
        }
      }
      return { logs: logs ?? [], names, roles };
    },
  });
  const systemLogs = logData?.logs ?? [];
  const names = logData?.names ?? {};
  const roles = logData?.roles ?? {};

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
    if (!log.performed_by) return { name: "System (automatic)", role: null };
    // A saved "Name (Role)" wins; otherwise use the account's name and current role
    const saved = /^(.*) \((Admin|Staff)\)$/.exec(log.performed_by_name ?? "");
    if (saved) return { name: saved[1], role: saved[2].toLowerCase() };
    return {
      name: log.performed_by_name || names[log.performed_by] || "Deleted user",
      role: roles[log.performed_by] ?? null,
    };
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
                  const a = describe(log, names);
                  return (
                    <tr key={log.id} className="border-b border-border last:border-0 hover:bg-muted/30 transition-colors">
                      {/* Who */}
                      <td className="p-3">
                        <div className="flex items-center gap-2.5">
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${u.role === "admin" ? "bg-amber-500/15 text-amber-500" : "bg-sky-500/15 text-sky-500"}`}>
                            {u.role === "admin" ? <ShieldCheck className="w-4 h-4" /> : <User className="w-4 h-4" />}
                          </div>
                          <span className="text-sm font-medium text-foreground">
                            {u.name}
                            {u.role && <span className="text-muted-foreground"> ({u.role === "admin" ? "Admin" : "Staff"})</span>}
                          </span>
                        </div>
                      </td>

                      {/* What */}
                      <td className="p-3">
                        <div className="flex flex-col items-start gap-1.5">
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium inline-flex items-center gap-1 ${toneClass[a.tone]}`}>
                            {log.action === "LOGIN" && <LogIn className="w-3 h-3" />}
                            {log.action === "LOGOUT" && <LogOut className="w-3 h-3" />}
                            {a.verb}
                          </span>
                          {a.label && (
                            <span className="text-sm text-foreground">
                              {a.label}
                              {a.name && <span className="font-medium">: {a.name}</span>}
                            </span>
                          )}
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
