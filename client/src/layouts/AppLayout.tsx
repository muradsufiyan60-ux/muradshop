import { useState } from 'react';
import { NavLink, Outlet, useNavigate, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  LayoutDashboard,
  Package,
  FolderTree,
  Boxes,
  CalendarClock,
  ArrowLeftRight,
  ShoppingCart,
  ClipboardList,
  Truck,
  Users,
  Receipt,
  FileBarChart,
  TrendingUp,
  UserCog,
  ScrollText,
  Settings,
  Bell,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
  LogOut,
  User as UserIcon,
  Menu,
  X,
  Store,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { useSettings } from '@/hooks/useSettings';
import { adminService } from '@/services/adminService';
import { isDemoModeActive } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  permissions?: string[];
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'OVERVIEW',
    items: [
      { label: 'Dashboard', to: '/', icon: LayoutDashboard, permissions: ['dashboard:view'] },
    ],
  },
  {
    title: 'INVENTORY',
    items: [
      { label: 'Products', to: '/products', icon: Package, permissions: ['products:view'] },
      { label: 'Categories', to: '/categories', icon: FolderTree, permissions: ['categories:view'] },
      { label: 'Stock Management', to: '/inventory', icon: Boxes, permissions: ['inventory:view'] },
      { label: 'Batches & Expiration', to: '/batches', icon: CalendarClock, permissions: ['batches:view'] },
      { label: 'Stock Movements', to: '/stock-movements', icon: ArrowLeftRight, permissions: ['inventory:view'] },
    ],
  },
  {
    title: 'OPERATIONS',
    items: [
      { label: 'Sales', to: '/sales', icon: ShoppingCart, permissions: ['sales:view'] },
      { label: 'Purchases', to: '/purchases', icon: ClipboardList, permissions: ['purchases:view'] },
      { label: 'Suppliers', to: '/suppliers', icon: Truck, permissions: ['suppliers:view'] },
      { label: 'Customers', to: '/customers', icon: Users, permissions: ['customers:view'] },
      { label: 'Expenses', to: '/expenses', icon: Receipt, permissions: ['expenses:view'] },
    ],
  },
  {
    title: 'ANALYTICS',
    items: [
      { label: 'Reports', to: '/reports', icon: FileBarChart, permissions: ['reports:view', 'reports:financial'] },
      { label: 'Analytics', to: '/analytics', icon: TrendingUp, permissions: ['reports:view', 'reports:financial'] },
    ],
  },
  {
    title: 'ADMINISTRATION',
    items: [
      { label: 'Users & Roles', to: '/users', icon: UserCog, permissions: ['users:view', 'roles:manage'] },
      { label: 'Activity Logs', to: '/activity-logs', icon: ScrollText, permissions: ['activity_logs:view'] },
      { label: 'Settings', to: '/settings', icon: Settings, permissions: ['settings:view'] },
    ],
  },
];

export function AppLayout() {
  const { user, logout, hasAnyPermission, hasPermission } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { settings } = useSettings();
  const businessName = settings?.businessName || 'Murad Shop';
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const { data: notifData } = useQuery({
    queryKey: ['notifications', 'badge'],
    queryFn: () => adminService.listNotifications({ unreadOnly: true }),
    enabled: hasPermission('notifications:view'),
    refetchInterval: 60000,
  });
  const unreadNotifications = notifData?.unreadCount ?? 0;

  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) =>
      item.permissions ? hasAnyPermission(...item.permissions) : true
    ),
  })).filter((group) => group.items.length > 0);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const initials =
    user?.fullName
      ?.split(' ')
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'AS';

  const renderNavLinks = (isMobile = false) => (
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {visibleGroups.map((group) => (
        <div key={group.title}>
          {!collapsed || isMobile ? (
            <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {group.title}
            </p>
          ) : (
            <div className="my-2 border-t border-sidebar-border" />
          )}
          <div className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => isMobile && setMobileOpen(false)}
                  title={collapsed && !isMobile ? item.label : undefined}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-sidebar-accent text-sidebar-accent-foreground shadow-sm'
                        : 'text-sidebar-foreground/80 hover:bg-muted hover:text-foreground',
                      collapsed && !isMobile && 'justify-center px-2'
                    )
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {!collapsed || isMobile ? <span className="truncate">{item.label}</span> : null}
                </NavLink>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={cn(
          'no-print hidden border-r border-sidebar-border bg-sidebar transition-all duration-200 lg:flex lg:flex-col',
          collapsed ? 'w-[72px]' : 'w-64'
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-sidebar-border px-3.5">
          <Link to="/" className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
              <Store className="h-5 w-5" />
            </div>
            {!collapsed ? (
              <div className="min-w-0">
                <span className="block truncate text-base font-bold tracking-tight text-foreground">
                  {businessName}
                </span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  Grocery ERP
                </span>
              </div>
            ) : null}
          </Link>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setCollapsed((c) => !c)}
            className="h-8 w-8 shrink-0"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </Button>
        </div>

        {renderNavLinks(false)}

        <div className="border-t border-sidebar-border p-3">
          <Link
            to="/profile"
            className={cn(
              'flex items-center gap-2.5 rounded-lg p-2 transition-colors hover:bg-muted',
              collapsed && 'justify-center'
            )}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
              {initials}
            </div>
            {!collapsed ? (
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{user?.fullName}</p>
                <p className="truncate text-xs text-muted-foreground">{user?.roleName}</p>
              </div>
            ) : null}
          </Link>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-72 flex-col bg-sidebar shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-sidebar-border px-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <Store className="h-5 w-5" />
                </div>
                <span className="text-base font-bold">{businessName}</span>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setMobileOpen(false)}>
                <X className="h-5 w-5" />
              </Button>
            </div>
            {renderNavLinks(true)}
          </aside>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between border-b bg-card/90 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </Button>
            <div className="hidden sm:flex items-center gap-2">
              <Badge variant="outline" className="font-normal text-xs">
                {user?.roleName}
              </Badge>
              {isDemoModeActive() ? (
                <Badge variant="secondary" className="font-normal text-xs">
                  Demo Preview
                </Badge>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>

            <Button
              variant="ghost"
              size="icon"
              className="relative"
              onClick={() => navigate('/notifications')}
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifications > 0 ? (
                <span className="absolute right-1.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
                  {unreadNotifications > 99 ? '99+' : unreadNotifications}
                </span>
              ) : null}
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="flex items-center gap-2 px-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
                    {initials}
                  </div>
                  <div className="hidden text-left sm:block">
                    <p className="text-sm font-medium leading-none">{user?.fullName}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{user?.email}</p>
                  </div>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>Account</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate('/profile')}>
                  <UserIcon className="h-4 w-4" />
                  Profile &amp; Password
                </DropdownMenuItem>
                {hasAnyPermission('settings:view') ? (
                  <DropdownMenuItem onClick={() => navigate('/settings')}>
                    <Settings className="h-4 w-4" />
                    Business Settings
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleLogout} className="text-destructive focus:text-destructive">
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1600px] flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
