import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export type PageKey = "dashboard" | "seniors" | "assistance" | "ncsc" | "reports";

export const ALL_PAGES: PageKey[] = ["dashboard", "seniors", "assistance", "ncsc", "reports"];

type MyAccess = { role: "admin" | "staff" | null; pages: PageKey[] };

/**
 * Real role + page access, read from the database (get_my_access RPC).
 * Admins can open everything. Staff can open only the pages the admin assigned.
 */
export function useUserRole() {
  const { user, loading: authLoading } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ["my_access", user?.id],
    enabled: !!user,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    queryFn: async (): Promise<MyAccess> => {
      const { data, error } = await (supabase as any).rpc("get_my_access");
      if (error) throw error;
      return data as MyAccess;
    },
  });

  const role = data?.role ?? null;
  const isAdmin = role === "admin";
  const pages: PageKey[] = data?.pages ?? [];

  return {
    role,
    isAdmin,
    pages,
    canAccess: (page: PageKey) => isAdmin || pages.includes(page),
    isLoading: authLoading || (!!user && isLoading),
  };
}
