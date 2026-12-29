import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/hooks/useAuth';
import { ThemeProvider } from '@/hooks/useTheme';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppLayout } from '@/layouts/AppLayout';
import { LoginPage } from '@/pages/LoginPage';

const DashboardPage = lazy(() =>
  import('@/pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const ProductsPage = lazy(() =>
  import('@/pages/ProductsPage').then((m) => ({ default: m.ProductsPage }))
);
const CategoriesPage = lazy(() =>
  import('@/pages/CategoriesPage').then((m) => ({ default: m.CategoriesPage }))
);
const InventoryPage = lazy(() =>
  import('@/pages/InventoryPage').then((m) => ({ default: m.InventoryPage }))
);
const BatchesPage = lazy(() =>
  import('@/pages/BatchesPage').then((m) => ({ default: m.BatchesPage }))
);
const StockMovementsPage = lazy(() =>
  import('@/pages/StockMovementsPage').then((m) => ({ default: m.StockMovementsPage }))
);
const SalesPage = lazy(() =>
  import('@/pages/SalesPage').then((m) => ({ default: m.SalesPage }))
);
const PurchasesPage = lazy(() =>
  import('@/pages/PurchasesPage').then((m) => ({ default: m.PurchasesPage }))
);
const SuppliersPage = lazy(() =>
  import('@/pages/SuppliersPage').then((m) => ({ default: m.SuppliersPage }))
);
const CustomersPage = lazy(() =>
  import('@/pages/CustomersPage').then((m) => ({ default: m.CustomersPage }))
);
const ExpensesPage = lazy(() =>
  import('@/pages/ExpensesPage').then((m) => ({ default: m.ExpensesPage }))
);
const ReportsPage = lazy(() =>
  import('@/pages/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);
const AnalyticsPage = lazy(() =>
  import('@/pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage }))
);
const UsersPage = lazy(() =>
  import('@/pages/UsersPage').then((m) => ({ default: m.UsersPage }))
);
const NotificationsPage = lazy(() =>
  import('@/pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage }))
);
const ActivityLogsPage = lazy(() =>
  import('@/pages/ActivityLogsPage').then((m) => ({ default: m.ActivityLogsPage }))
);
const SettingsPage = lazy(() =>
  import('@/pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const ProfilePage = lazy(() =>
  import('@/pages/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30 * 1000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function PageLoader() {
  return (
    <div className="flex min-h-[240px] items-center justify-center">
      <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
    </div>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <BrowserRouter basename={import.meta.env.BASE_URL}>
            <Suspense fallback={<PageLoader />}>
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route element={<ProtectedRoute />}>
                  <Route element={<AppLayout />}>
                    <Route element={<ProtectedRoute requiredPermissions={['dashboard:view']} />}>
                      <Route path="/" element={<DashboardPage />} />
                    </Route>
                    <Route element={<ProtectedRoute requiredPermissions={['products:view']} />}>
                      <Route path="/products" element={<ProductsPage />} />
                    </Route>
                    <Route element={<ProtectedRoute requiredPermissions={['categories:view']} />}>
                      <Route path="/categories" element={<CategoriesPage />} />
                    </Route>
                    <Route element={<ProtectedRoute requiredPermissions={['inventory:view']} />}>
                      <Route path="/inventory" element={<InventoryPage />} />
                      <Route path="/stock-movements" element={<StockMovementsPage />} />
                    </Route>
                    <Route element={<ProtectedRoute requiredPermissions={['batches:view']} />}>
                      <Route path="/batches" element={<BatchesPage />} />
                    </Route>
                    <Route element={<ProtectedRoute requiredPermissions={['sales:view']} />}>
                      <Route path="/sales" element={<SalesPage />} />
                    </Route>
                    <Route element={<ProtectedRoute requiredPermissions={['purchases:view']} />}>
                      <Route path="/purchases" element={<PurchasesPage />} />
                    </Route>
                    <Route element={<ProtectedRoute requiredPermissions={['suppliers:view']} />}>
                      <Route path="/suppliers" element={<SuppliersPage />} />
                    </Route>
                    <Route element={<ProtectedRoute requiredPermissions={['customers:view']} />}>
                      <Route path="/customers" element={<CustomersPage />} />
                    </Route>
                    <Route element={<ProtectedRoute requiredPermissions={['expenses:view']} />}>
                      <Route path="/expenses" element={<ExpensesPage />} />
                    </Route>
                    <Route
                      element={
                        <ProtectedRoute requiredPermissions={['reports:view', 'reports:financial']} />
                      }
                    >
                      <Route path="/reports" element={<ReportsPage />} />
                      <Route path="/analytics" element={<AnalyticsPage />} />
                    </Route>
                    <Route
                      element={
                        <ProtectedRoute requiredPermissions={['users:view', 'roles:manage']} />
                      }
                    >
                      <Route path="/users" element={<UsersPage />} />
                    </Route>
                    <Route element={<ProtectedRoute requiredPermissions={['notifications:view']} />}>
                      <Route path="/notifications" element={<NotificationsPage />} />
                    </Route>
                    <Route element={<ProtectedRoute requiredPermissions={['activity_logs:view']} />}>
                      <Route path="/activity-logs" element={<ActivityLogsPage />} />
                    </Route>
                    <Route element={<ProtectedRoute requiredPermissions={['settings:view']} />}>
                      <Route path="/settings" element={<SettingsPage />} />
                    </Route>
                    <Route path="/profile" element={<ProfilePage />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Route>
                </Route>
              </Routes>
            </Suspense>
          </BrowserRouter>
          <Toaster richColors position="top-right" />
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
