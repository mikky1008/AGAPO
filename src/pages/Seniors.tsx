import { useState } from "react";
import { sendNotificationEmail } from "@/lib/notificationEmail";
import { computePriority, calculateAge } from "@/lib/priorityScoring";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useUserRole } from "@/hooks/useUserRole";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, Plus, Eye, Pencil, Trash2, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import SeniorForm from "@/components/SeniorForm";
import SeniorProfile from "@/components/SeniorProfile";
import ChatAgent from "@/components/ChatAgent";
import { useToast } from "@/hooks/use-toast";

const Seniors = () => {
  const [search, setSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [viewSeniorId, setViewSeniorId] = useState<string | null>(null);
  const [editSenior, setEditSenior] = useState<any>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [showDeleted, setShowDeleted] = useState(false);
  const [ineligibilityDialog, setIneligibilityDialog] = useState<{ id: string; name: string; current: boolean; reason: string } | null>(null);
  const [ineligibilityReason, setIneligibilityReason] = useState("");
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { isAdmin } = useUserRole();
  const { toast } = useToast();

  const { data: seniors = [] } = useQuery({
    queryKey: ["seniors", showDeleted],
    queryFn: async () => {
      let q = supabase.from("seniors").select("*").is("deleted_at", null).order("created_at", { ascending: false });
      // RLS already filters deleted rows for non-admins; admins use showDeleted toggle
      if (isAdmin && showDeleted) {
        q = supabase.from("seniors").select("*").not("deleted_at", "is", null).order("created_at", { ascending: false });
      }
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },
  });

  const uploadPhoto = async (file: File, seniorId: string): Promise<string | null> => {
    const ext = file.name.split(".").pop();
    const path = `photos/${seniorId}.${ext}`;
    const { error } = await supabase.storage.from("senior-photos").upload(path, file, { upsert: true });
    if (error) return null;
    const { data } = supabase.storage.from("senior-photos").getPublicUrl(path);
    return data.publicUrl;
  };

  const addMutation = useMutation({
    mutationFn: async ({ payload, photoFile }: { payload: any; photoFile?: File | null }) => {
      const { data, error } = await supabase.from("seniors").insert({ ...payload, created_by: user?.id }).select("id").single();
      if (error) throw error;
      if (photoFile && data) {
        const photoUrl = await uploadPhoto(photoFile, data.id);
        if (photoUrl) await supabase.from("seniors").update({ photo: photoUrl }).eq("id", data.id);
      }
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["seniors"] });
      setAddOpen(false);
      toast({ title: "Senior Registered", description: "New senior citizen has been added." });
      const name = `${variables.payload.first_name} ${variables.payload.last_name}`;
      sendNotificationEmail("new_senior", `New senior ${name} has been registered.`, "New Senior Registered");
    },
    onError: (error: any) => toast({ title: "Error", description: error.message, variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data, photoFile }: { id: string; data: any; photoFile?: File | null }) => {
      let photoUrl = data.photo;
      if (photoFile) photoUrl = await uploadPhoto(photoFile, id);
      const { error } = await supabase.from("seniors").update({ ...data, photo: photoUrl || data.photo }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["seniors"] });
      setEditOpen(false);
      setEditSenior(null);
      toast({ title: "Senior Updated", description: "Record has been updated successfully." });
    },
    onError: (error: any) => toast({ title: "Error", description: error.message, variant: "destructive" }),
  });

  // Soft delete via RPC
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("soft_delete_senior", { _senior_id: id });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["seniors"] });
      setDeleteId(null);
      toast({ title: "Senior Archived", description: "Record has been soft-deleted and can be restored by an admin." });
    },
    onError: (error: any) => toast({ title: "Error", description: error.message, variant: "destructive" }),
  });

  // Restore (admin only)
  const restoreMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("restore_senior", { _senior_id: id });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["seniors"] });
      toast({ title: "Senior Restored", description: "Record has been restored successfully." });
    },
    onError: (error: any) => toast({ title: "Error", description: error.message, variant: "destructive" }),
  });

  const toggleIneligibilityMutation = useMutation({
    mutationFn: async ({ id, ineligible, reason }: { id: string; ineligible: boolean; reason: string }) => {
      const { error } = await supabase
        .from("seniors")
        .update({ financial_ineligible: ineligible, ineligibility_reason: ineligible ? reason : null } as any)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["seniors"] });
      toast({ title: "Updated", description: "Financial assistance eligibility updated." });
      setIneligibilityDialog(null);
    },
    onError: (error: any) => toast({ title: "Error", description: error.message, variant: "destructive" }),
  });

  const filtered = seniors.filter(
    (s) =>
      `${s.first_name} ${s.last_name}`.toLowerCase().includes(search.toLowerCase()) ||
      s.address.toLowerCase().includes(search.toLowerCase())
  );

  const filteredEligible = filtered.filter((s) => !(s as any).financial_ineligible);
  const filteredIneligible = filtered.filter((s) => !!(s as any).financial_ineligible);

  const viewSenior = seniors.find((s) => s.id === viewSeniorId);

  const priorityColor = (level: string) => {
    switch (level) {
      case "High": return "bg-red-500/15 text-red-400 border-red-500/30";
      case "Medium": return "bg-amber-500/15 text-amber-400 border-amber-500/30";
      default: return "bg-red-500/15 text-red-400 border-red-500/30";
    }
  };

  const buildSeniorPayload = (formData: any) => {
    const age = calculateAge(formData.birthDate);
    const seniorData = {
      first_name: formData.firstName,
      last_name: formData.lastName,
      age,
      birth_date: formData.birthDate,
      gender: formData.gender,
      address: formData.address,
      contact_number: formData.contactNumber,
      emergency_contact: formData.emergencyContact || null,
      illnesses: formData.illnesses ? formData.illnesses.split(",").map((s: string) => s.trim()) : [],
      living_alone: formData.livingStatus === "Living Alone",
      with_family: formData.livingStatus === "With Family",
      living_status: formData.livingStatus,
      income_level: formData.incomeLevel,
    };
    const priority = computePriority(seniorData as any);
    return { ...seniorData, priority_level: priority.level, priority_score: priority.score };
  };

  const handleAddSenior = (formData: any, photoFile?: File | null) => {
    addMutation.mutate({ payload: buildSeniorPayload(formData), photoFile });
  };

  const handleEditSenior = (formData: any, photoFile?: File | null) => {
    if (!editSenior) return;
    updateMutation.mutate({ id: editSenior.id, data: buildSeniorPayload(formData), photoFile });
  };

  const openEdit = (senior: any) => { setEditSenior(senior); setEditOpen(true); };

  const getEditInitialData = () => {
    if (!editSenior) return undefined;
    return {
      firstName: editSenior.first_name,
      lastName: editSenior.last_name,
      birthDate: editSenior.birth_date,
      gender: editSenior.gender,
      address: editSenior.address,
      contactNumber: editSenior.contact_number || "",
      emergencyContact: editSenior.emergency_contact || "",
      illnesses: editSenior.illnesses?.join(", ") || "",
      livingStatus: editSenior.living_status || (editSenior.living_alone ? "Living Alone" : "With Family"),
      maritalStatus: editSenior.marital_status || "Single",
      incomeLevel: editSenior.income_level || "Low",
    };
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="page-title">Senior Citizens</h1>
          <p className="page-subtitle">{seniors.length} {showDeleted ? "archived" : "registered"} seniors</p>
        </div>
        <div className="flex items-center gap-2">
          {isAdmin && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowDeleted(!showDeleted)}
              className={showDeleted ? "border-destructive text-destructive" : ""}
            >
              <Trash2 className="w-3.5 h-3.5 mr-1.5" />
              {showDeleted ? "View Active" : "View Archived"}
            </Button>
          )}
          {!showDeleted && (
            <Dialog open={addOpen} onOpenChange={setAddOpen}>
              <DialogTrigger asChild>
                <Button><Plus className="w-4 h-4 mr-2" /> Add Senior</Button>
              </DialogTrigger>
              <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
                <DialogHeader><DialogTitle style={{ fontFamily: "Sora, sans-serif" }}>Register New Senior</DialogTitle></DialogHeader>
                <SeniorForm onSubmit={handleAddSenior} submitLabel="Register Senior" />
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input placeholder="Search by name or address..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" />
      </div>

      {showDeleted && isAdmin && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-sm text-destructive">
          Showing archived (soft-deleted) records. These are hidden from staff.
        </div>
      )}

      <div className="glass-table">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border bg-muted/50">
                <th className="text-left p-3 text-xs font-medium text-muted-foreground uppercase">Name</th>
                <th className="text-left p-3 text-xs font-medium text-muted-foreground uppercase">Age</th>
                <th className="text-left p-3 text-xs font-medium text-muted-foreground uppercase hidden sm:table-cell">Address</th>
                <th className="text-left p-3 text-xs font-medium text-muted-foreground uppercase">Financial Aid</th>
                <th className="text-left p-3 text-xs font-medium text-muted-foreground uppercase hidden md:table-cell">NCSC</th>
                <th className="text-left p-3 text-xs font-medium text-muted-foreground uppercase">Actions</th>
              </tr>
            </thead>
            <tbody>
              {/* ── Eligible Section ── */}
              {filteredEligible.length > 0 && (
                <tr className="bg-emerald-500/5 border-b border-emerald-500/20">
                  <td colSpan={6} className="px-3 py-1.5 text-xs font-semibold text-emerald-400 uppercase tracking-wider">
                    ✓ Eligible for Financial Assistance ({filteredEligible.length})
                  </td>
                </tr>
              )}
              {filteredEligible.map((senior) => {
                const currentAge = calculateAge(senior.birth_date);
                const isArchived = !!senior.deleted_at;
                return (
                  <tr key={senior.id} className={`border-b border-border last:border-0 transition-colors ${isArchived ? "opacity-60" : "hover:bg-muted/30"}`}>
                    <td className="p-3 text-sm font-medium text-foreground">{senior.first_name} {senior.last_name}</td>
                    <td className="p-3 text-sm text-muted-foreground">{currentAge}</td>
                    <td className="p-3 text-sm text-muted-foreground hidden sm:table-cell">{senior.address}</td>
                    <td className="p-3">
                      <span className="text-xs px-2 py-0.5 rounded-full border bg-emerald-500/15 text-emerald-400 border-emerald-500/30">
                        ✓ Eligible
                      </span>
                    </td>
                    <td className="p-3 hidden md:table-cell">
                      {currentAge >= 100 ? (
                        <span className="text-xs px-2 py-0.5 rounded-full border bg-red-500/15 text-red-400 border-red-500/30">👑 Centenarian</span>
                      ) : currentAge >= 80 ? (
                        <span className="text-xs px-2 py-0.5 rounded-full border bg-amber-500/15 text-amber-400 border-amber-500/30">🏅 NCSC Eligible</span>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-1">
                        {!isArchived && (
                          <>
                            <Button variant="ghost" size="sm" onClick={() => setViewSeniorId(senior.id)} title="View">
                              <Eye className="w-4 h-4" />
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => openEdit(senior)} title="Edit">
                              <Pencil className="w-4 h-4" />
                            </Button>
                          </>
                        )}
                        {isAdmin && !isArchived && (
                          <Button
                            variant="ghost" size="sm"
                            title="Mark as ineligible for financial assistance"
                            className="text-muted-foreground"
                            onClick={() => {
                              setIneligibilityReason("");
                              setIneligibilityDialog({ id: senior.id, name: `${senior.first_name} ${senior.last_name}`, current: false, reason: "" });
                            }}
                          >
                            <span className="text-sm">🚫</span>
                          </Button>
                        )}
                        {isAdmin && !isArchived && (
                          <Button variant="ghost" size="sm" onClick={() => setDeleteId(senior.id)} title="Archive" className="text-destructive hover:text-destructive">
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                        {isAdmin && isArchived && (
                          <Button variant="ghost" size="sm" onClick={() => restoreMutation.mutate(senior.id)} title="Restore" className="text-primary hover:text-primary">
                            <RotateCcw className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {/* ── Ineligible Section ── */}
              {filteredIneligible.length > 0 && (
                <tr className="bg-amber-500/5 border-b border-amber-500/20 border-t-2 border-t-amber-500/20">
                  <td colSpan={6} className="px-3 py-1.5 text-xs font-semibold text-amber-400 uppercase tracking-wider">
                    ⚠️ Ineligible for Financial Assistance ({filteredIneligible.length})
                  </td>
                </tr>
              )}
              {filteredIneligible.map((senior) => {
                const currentAge = calculateAge(senior.birth_date);
                const isArchived = !!senior.deleted_at;
                return (
                  <tr key={senior.id} className={`border-b border-border last:border-0 transition-colors ${isArchived ? "opacity-60" : "hover:bg-muted/30"}`}>
                    <td className="p-3 text-sm font-medium text-foreground">{senior.first_name} {senior.last_name}</td>
                    <td className="p-3 text-sm text-muted-foreground">{currentAge}</td>
                    <td className="p-3 text-sm text-muted-foreground hidden sm:table-cell">{senior.address}</td>
                    <td className="p-3">
                      <span className="text-xs px-2 py-0.5 rounded-full border bg-amber-500/15 text-amber-400 border-amber-500/30" title={(senior as any).ineligibility_reason || ""}>
                        ⚠️ Ineligible
                      </span>
                    </td>
                    <td className="p-3 hidden md:table-cell">
                      {currentAge >= 100 ? (
                        <span className="text-xs px-2 py-0.5 rounded-full border bg-red-500/15 text-red-400 border-red-500/30">👑 Centenarian</span>
                      ) : currentAge >= 80 ? (
                        <span className="text-xs px-2 py-0.5 rounded-full border bg-amber-500/15 text-amber-400 border-amber-500/30">🏅 NCSC Eligible</span>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-1">
                        {!isArchived && (
                          <>
                            <Button variant="ghost" size="sm" onClick={() => setViewSeniorId(senior.id)} title="View">
                              <Eye className="w-4 h-4" />
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => openEdit(senior)} title="Edit">
                              <Pencil className="w-4 h-4" />
                            </Button>
                          </>
                        )}
                        {isAdmin && !isArchived && (
                          <Button
                            variant="ghost" size="sm"
                            title="Restore eligibility for financial assistance"
                            className="text-amber-400 hover:text-amber-300"
                            onClick={() => {
                              setIneligibilityReason((senior as any).ineligibility_reason || "");
                              setIneligibilityDialog({ id: senior.id, name: `${senior.first_name} ${senior.last_name}`, current: true, reason: (senior as any).ineligibility_reason || "" });
                            }}
                          >
                            <span className="text-sm">🚫</span>
                          </Button>
                        )}
                        {isAdmin && !isArchived && (
                          <Button variant="ghost" size="sm" onClick={() => setDeleteId(senior.id)} title="Archive" className="text-destructive hover:text-destructive">
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                        {isAdmin && isArchived && (
                          <Button variant="ghost" size="sm" onClick={() => restoreMutation.mutate(senior.id)} title="Restore" className="text-primary hover:text-primary">
                            <RotateCcw className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filtered.length === 0 && (
                <tr><td colSpan={6} className="p-8 text-center text-muted-foreground">No seniors found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Sliding Profile Panel */}
      <Sheet open={!!viewSeniorId} onOpenChange={() => setViewSeniorId(null)}>
        <SheetContent side="right" className="w-[420px] sm:w-[480px] overflow-y-auto">
          <SheetHeader className="mb-4">
            <SheetTitle style={{ fontFamily: "Sora, sans-serif" }}>Senior Profile</SheetTitle>
          </SheetHeader>
          {viewSenior && <SeniorProfile senior={viewSenior} />}
        </SheetContent>
      </Sheet>

      {/* Edit Dialog */}
      <Dialog open={editOpen} onOpenChange={(open) => { setEditOpen(open); if (!open) setEditSenior(null); }}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle style={{ fontFamily: "Sora, sans-serif" }}>Edit Senior Record</DialogTitle></DialogHeader>
          {editSenior && (
            <SeniorForm
              onSubmit={handleEditSenior}
              initialData={getEditInitialData()}
              initialPhotoUrl={editSenior.photo || null}
              submitLabel="Save Changes"
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Financial Ineligibility Dialog */}
      <Dialog open={!!ineligibilityDialog} onOpenChange={(open) => { if (!open) setIneligibilityDialog(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle style={{ fontFamily: "Sora, sans-serif" }}>
              {ineligibilityDialog?.current ? "Remove Ineligibility" : "Mark as Ineligible for Financial Aid"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {ineligibilityDialog?.current
                ? `Remove the financial aid restriction for ${ineligibilityDialog?.name}? They will be eligible for financial assistance again.`
                : `Mark ${ineligibilityDialog?.name} as ineligible for financial assistance.`}
            </p>
            {!ineligibilityDialog?.current && (
              <div className="space-y-2">
                <label className="text-xs font-medium text-foreground block">Reason <span className="text-red-400">*</span></label>
                <div className="grid grid-cols-2 gap-2">
                  {["Has SSS pension", "Has PAG-IBIG pension", "Has GSIS pension", "Has private pension", "Supported by family", "Other income source"].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setIneligibilityReason(r)}
                      className={`text-xs px-3 py-2 rounded-lg border text-left transition-colors ${ineligibilityReason === r ? "border-amber-500 bg-amber-500/10 text-amber-400" : "border-border text-muted-foreground hover:bg-muted/50"}`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  placeholder="Or type a custom reason..."
                  value={ineligibilityReason}
                  onChange={(e) => setIneligibilityReason(e.target.value)}
                  className="w-full bg-muted/50 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>
            )}
            <div className="flex gap-2 pt-1">
              <button
                className="flex-1 px-4 py-2.5 rounded-xl border border-border text-sm font-medium text-muted-foreground hover:bg-muted/50 transition-colors"
                onClick={() => setIneligibilityDialog(null)}
              >Cancel</button>
              <button
                className={`flex-1 px-4 py-2.5 rounded-xl text-sm font-bold text-white transition-all hover:opacity-90 disabled:opacity-50 ${ineligibilityDialog?.current ? "bg-emerald-600" : "bg-amber-600"}`}
                disabled={!ineligibilityDialog?.current && !ineligibilityReason.trim()}
                onClick={() => {
                  if (!ineligibilityDialog) return;
                  toggleIneligibilityMutation.mutate({
                    id: ineligibilityDialog.id,
                    ineligible: !ineligibilityDialog.current,
                    reason: ineligibilityReason.trim(),
                  });
                }}
              >
                {ineligibilityDialog?.current ? "✓ Restore Eligibility" : "⚠️ Mark Ineligible"}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Archive Confirmation */}
      <AlertDialog open={!!deleteId} onOpenChange={(open) => { if (!open) setDeleteId(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive this record?</AlertDialogTitle>
            <AlertDialogDescription>
              This will archive the senior citizen record. It will be hidden from staff but can be restored by an admin at any time.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteId && deleteMutation.mutate(deleteId)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Archive
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Seniors;
