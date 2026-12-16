import { useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useUserRole } from "@/hooks/useUserRole";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Staff must enter their name before using the system. Admins skip this. */
export default function OperatorGate({ children }: { children: ReactNode }) {
  const { session, signOut } = useAuth();
  const { role, isLoading: roleLoading } = useUserRole();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // The access token holds the session id, which is new on every sign-in
  let sessionId: string | undefined;
  try {
    const part = session?.access_token.split(".")[1] ?? "";
    sessionId = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/"))).session_id;
  } catch { /* no session yet */ }

  const queryKey = ["operator_name", sessionId];
  const operator = useQuery({
    queryKey,
    enabled: role === "staff" && !!sessionId,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("get_operator_name");
      if (error) throw error;
      return (data as string | null) ?? null;
    },
  });

  const center = "min-h-screen flex items-center justify-center bg-background p-4";
  if (roleLoading || (role === "staff" && operator.isLoading))
    return <div className={center}><p className="text-muted-foreground">Loading...</p></div>;
  if (role !== "staff" || operator.data) return <>{children}</>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    const { error } = await (supabase as any).rpc("set_operator_name", { _name: name });
    if (error) {
      setError(error.message);
      setSaving(false);
      return;
    }
    try {
      await (supabase as any).rpc("log_auth_event", { _event: "LOGIN" });
    } catch { /* never block entry */ }
    await queryClient.invalidateQueries({ queryKey });
    setSaving(false);
  };

  return (
    <div className={center}>
      <form onSubmit={submit} className="glass-card w-full max-w-sm p-6 space-y-4">
        <h1 className="page-title">Who is using this account?</h1>
        <p className="text-sm text-muted-foreground">Your name will be recorded on every change you make.</p>
        <div className="space-y-2">
          <Label htmlFor="operator">Full name</Label>
          <Input id="operator" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus />
        </div>
        {(error || operator.error) && (
          <p className="text-sm text-destructive">{error || (operator.error as Error).message}</p>
        )}
        <Button type="submit" className="w-full" disabled={saving || name.trim().length < 2}>
          {saving ? "Saving…" : "Enter system"}
        </Button>
        <Button type="button" variant="ghost" className="w-full" onClick={signOut}>Sign out</Button>
      </form>
    </div>
  );
}
