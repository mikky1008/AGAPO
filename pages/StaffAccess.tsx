import { useState } from "react";
import { Navigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { UserCog, Wifi, Users as UsersIcon, ShieldOff } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useUserRole, ALL_PAGES, type PageKey } from "@/hooks/useUserRole";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";

const PAGE_LABELS: Record<PageKey, string> = {
  dashboard: "Dashboard",
  seniors: "Senior Citizens (add and edit)",
  assistance: "Assistance Records",
  ncsc: "NCSC / ECA",
  reports: "Reports",
};

const CHIP_LABELS: Record<PageKey, string> = {
  dashboard: "Dashboard",
  seniors: "Senior Citizens",
  assistance: "Assistance Records",
  ncsc: "NCSC / ECA",
  reports: "Reports",
};

type StaffRow = {
  user_id: string;
  email: string;
  full_name: string | null;
  role: string;
  is_active: boolean;
  last_seen_at: string | null;
  is_online: boolean;
  pages: PageKey[];
};

const StaffAccess = () => {
  // ── ALL hooks before any conditional return ───────────────
  const { isAdmin, isLoading: roleLoading } = useUserRole();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<StaffRow | null>(null);
  const [draft, setDraft] = useState<PageKey[]>([]);

  const { data: staff = [], isLoading } = useQuery({
    queryKey: ["staff_access_list"],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("list_staff_access");
      if (error) throw error;
      return (data ?? []) as StaffRow[];
    },
    enabled: isAdmin,
    refetchInterval: 30_000, // keeps the Online / Offline dots fresh
  });

  const saveMutation = useMutation({
    mutationFn: async ({ userId, pages }: { userId: string; pages: PageKey[] }) => {
      const { error } = await (supabase as any).rpc("set_staff_access", {
        _target_user_id: userId,
        _pages: pages,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["staff_access_list"] });
      toast({ title: "Access saved", description: `${selected?.full_name || selected?.email} can now open the selected pages.` });
      setSelected(null);
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  if (roleLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <p className="text-sm text-muted-foreground">Checking permissions…</p>
      </div>
    );
  }
  if (!isAdmin) return <Navigate to="/dashboard" replace />;

  const onlineCount = staff.filter((s) => s.is_online).length;
  const noAccessCount = staff.filter((s) => s.pages.length === 0).length;

  const openEditor = (s: StaffRow) => {
    setSelected(s);
    setDraft(s.pages);
  };

  const togglePage = (page: PageKey, checked: boolean) =>
    setDraft((prev) =>
      ALL_PAGES.filter((p) => (p === page ? checked : prev.includes(p)))
    );

  const unchanged =
    !!selected &&
    selected.pages.length === draft.length &&
    selected.pages.every((p) => draft.includes(p));

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
          <UserCog className="w-5 h-5 text-primary" />
        </div>
        <div>
          <h1 className="page-title">Staff Access</h1>
          <p className="page-subtitle">See who is logged in and choose which pages each staff member can open</p>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="stat-card flex items-center gap-3">
          <Wifi className="w-4 h-4 text-green-500" />
          <div>
            <p className="text-2xl font-bold text-foreground">{onlineCount}</p>
            <p className="text-xs text-muted-foreground">Staff online now</p>
          </div>
        </div>
        <div className="stat-card flex items-center gap-3">
          <UsersIcon className="w-4 h-4 text-primary" />
          <div>
            <p className="text-2xl font-bold text-foreground">{staff.length}</p>
            <p className="text-xs text-muted-foreground">Staff accounts</p>
          </div>
        </div>
        <div className="stat-card flex items-center gap-3">
          <ShieldOff className="w-4 h-4 text-amber-500" />
          <div>
            <p className="text-2xl font-bold text-foreground">{noAccessCount}</p>
            <p className="text-xs text-muted-foreground">No pages assigned</p>
          </div>
        </div>
      </div>

      <div className="flex flex-col xl:flex-row gap-6 items-start">
        {/* Staff table */}
        <div className="glass-table w-full xl:flex-1 min-w-0">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="text-left p-3 text-xs font-medium text-muted-foreground uppercase">Staff</th>
                  <th className="text-left p-3 text-xs font-medium text-muted-foreground uppercase">Status</th>
                  <th className="text-left p-3 text-xs font-medium text-muted-foreground uppercase">Can access</th>
                  <th className="p-3" />
                </tr>
              </thead>
              <tbody>
                {isLoading && (
                  <tr><td colSpan={4} className="p-8 text-center text-muted-foreground text-sm">Loading staff…</td></tr>
                )}
                {!isLoading && staff.map((s) => (
                  <tr
                    key={s.user_id}
                    className={`border-b border-border last:border-0 transition-colors ${selected?.user_id === s.user_id ? "bg-muted/40" : "hover:bg-muted/30"}`}
                  >
                    <td className="p-3">
                      <p className="text-sm font-medium text-foreground">{s.full_name || "—"}</p>
                      <p className="text-xs text-muted-foreground">{s.email}</p>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <span className={`inline-block w-2 h-2 rounded-full ${s.is_online ? "bg-green-500" : "bg-muted-foreground/50"}`} />
                        <span className={`text-sm font-medium ${s.is_online ? "text-green-500" : "text-muted-foreground"}`}>
                          {s.is_online ? "Online" : "Offline"}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5 pl-4">
                        {s.is_online
                          ? "Active now"
                          : s.last_seen_at
                            ? `Last active ${formatDistanceToNow(new Date(s.last_seen_at), { addSuffix: true })}`
                            : "Never logged in"}
                      </p>
                      {!s.is_active && (
                        <p className="text-xs text-red-400 mt-0.5 pl-4">Account inactive</p>
                      )}
                    </td>
                    <td className="p-3">
                      {s.pages.length === 0 ? (
                        <span className="text-xs text-muted-foreground">No access yet</span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {s.pages.map((p) => (
                            <span key={p} className="text-xs px-2 py-0.5 rounded-full font-medium border bg-amber-500/15 text-amber-400 border-amber-500/30">
                              {CHIP_LABELS[p]}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-right">
                      <Button size="sm" variant="outline" onClick={() => openEditor(s)}>
                        {selected?.user_id === s.user_id ? "Editing…" : "Edit access"}
                      </Button>
                    </td>
                  </tr>
                ))}
                {!isLoading && staff.length === 0 && (
                  <tr><td colSpan={4} className="p-8 text-center text-muted-foreground text-sm">No staff accounts yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Edit panel */}
        <div className="stat-card w-full xl:w-[340px] xl:shrink-0 space-y-3">
          {!selected ? (
            <p className="text-sm text-muted-foreground">
              Choose “Edit access” on a staff member to decide which pages they can open.
            </p>
          ) : (
            <>
              <div>
                <h2 className="text-base font-semibold text-foreground" style={{ fontFamily: "Sora, sans-serif" }}>
                  Edit access: {selected.full_name || selected.email}
                </h2>
                <p className="text-xs text-muted-foreground mt-1">
                  Checked pages show in this staff member's menu. Everything else stays hidden.
                </p>
              </div>

              <div>
                {ALL_PAGES.map((p) => (
                  <label
                    key={p}
                    htmlFor={`page-${p}`}
                    className="flex items-center gap-3 min-h-[44px] border-t border-border cursor-pointer text-sm text-foreground"
                  >
                    <Checkbox
                      id={`page-${p}`}
                      checked={draft.includes(p)}
                      onCheckedChange={(v) => togglePage(p, v === true)}
                    />
                    {PAGE_LABELS[p]}
                  </label>
                ))}
                <label className="flex items-center gap-3 min-h-[44px] border-t border-border text-sm text-muted-foreground">
                  <Checkbox disabled checked={false} />
                  Audit Log (admin only)
                </label>
              </div>

              <div className="flex gap-2 pt-1">
                <Button
                  className="flex-1"
                  disabled={unchanged || saveMutation.isPending}
                  onClick={() => saveMutation.mutate({ userId: selected.user_id, pages: draft })}
                >
                  {saveMutation.isPending ? "Saving…" : "Save access"}
                </Button>
                <Button variant="outline" onClick={() => setSelected(null)}>Cancel</Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default StaffAccess;
