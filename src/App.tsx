import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { ThemeProvider } from "./contexts/ThemeContext";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Seniors from "./pages/Seniors";
import Assistance from "./pages/Assistance";
import Reports from "./pages/Reports";
import NCSC from "./pages/NCSC";
import Profile from "./pages/Profile";
import ResetPassword from "./pages/ResetPassword";
import NotFound from "./pages/NotFound";
import AgentLogs from "./pages/AgentLogs";
import StaffAccess from "./pages/StaffAccess";
import { useUserRole, ALL_PAGES, type PageKey } from "./hooks/useUserRole";
import AppLayout from "./components/AppLayout";
import OperatorGate from "./components/OperatorGate";

const queryClient = new QueryClient();

const PAGE_PATHS: Record<PageKey, string> = {
  dashboard: "/dashboard",
  seniors: "/seniors",
  assistance: "/assistance",
  ncsc: "/ncsc",
  reports: "/reports",
};

const Loading = () => (
  <div className="min-h-screen flex items-center justify-center bg-background">
    <p className="text-muted-foreground">Loading...</p>
  </div>
);

// Blocks pages the admin has not assigned to this staff member
const AccessGuard = ({ page, adminOnly, children }: { page?: PageKey; adminOnly?: boolean; children: React.ReactNode }) => {
  const { isAdmin, canAccess, isLoading } = useUserRole();
  if (isLoading) return <p className="text-sm text-muted-foreground py-20 text-center">Checking permissions…</p>;
  if (adminOnly && !isAdmin) return <Navigate to={firstAllowedPath(canAccess)} replace />;
  if (page && !canAccess(page)) return <Navigate to={firstAllowedPath(canAccess)} replace />;
  return <>{children}</>;
};

const firstAllowedPath = (canAccess: (p: PageKey) => boolean) => {
  const first = ALL_PAGES.find((p) => canAccess(p));
  return first ? PAGE_PATHS[first] : "/profile";
};

const ProtectedRoute = ({ children, page, adminOnly }: { children: React.ReactNode; page?: PageKey; adminOnly?: boolean }) => {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/" replace />;
  return (
    <OperatorGate>
      <AppLayout>
        <AccessGuard page={page} adminOnly={adminOnly}>{children}</AccessGuard>
      </AppLayout>
    </OperatorGate>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider>
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <Routes>
              <Route path="/"               element={<Login />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/dashboard"  element={<ProtectedRoute page="dashboard"><Dashboard /></ProtectedRoute>} />
              <Route path="/seniors"    element={<ProtectedRoute page="seniors"><Seniors /></ProtectedRoute>} />
              <Route path="/assistance" element={<ProtectedRoute page="assistance"><Assistance /></ProtectedRoute>} />
              <Route path="/ncsc"       element={<ProtectedRoute page="ncsc"><NCSC /></ProtectedRoute>} />
              <Route path="/reports"    element={<ProtectedRoute page="reports"><Reports /></ProtectedRoute>} />
              <Route path="/agent-logs" element={<ProtectedRoute adminOnly><AgentLogs /></ProtectedRoute>} />
              <Route path="/staff-access" element={<ProtectedRoute adminOnly><StaffAccess /></ProtectedRoute>} />
              <Route path="/profile"    element={<ProtectedRoute><Profile /></ProtectedRoute>} />
              <Route path="*"           element={<NotFound />} />
            </Routes>
          </BrowserRouter>
        </TooltipProvider>
      </AuthProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;