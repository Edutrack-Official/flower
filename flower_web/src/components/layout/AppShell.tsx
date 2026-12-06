import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { clsx } from "@/lib/clsx";
import { useAuth } from "@/contexts/AuthContext";
import { APP_NAME, LogoMark } from "./Logo";

/**
 * LendBook's admin frame — dark sidebar, fixed topbar, a slide-over sheet
 * below `lg` — with one change: the menu has submenus, so the sidebar stays
 * open at its full width instead of collapsing to an icon rail.
 */

interface NavItem {
  to: string;
  label: string;
  end?: boolean;
}
interface NavGroup {
  label: string;
  icon: string;
  items: NavItem[];
}

export const NAV: NavGroup[] = [
  { label: "Dashboard", icon: "space_dashboard", items: [{ to: "/", label: "Overview", end: true }] },
  { label: "Customers", icon: "groups", items: [{ to: "/customers", label: "Customer List" }] },
  { label: "Vendors", icon: "storefront", items: [{ to: "/vendors", label: "Vendor List" }] },
  { label: "Products", icon: "local_florist", items: [{ to: "/products", label: "Product List" }] },
  {
    label: "Sales",
    icon: "point_of_sale",
    items: [
      { to: "/sales/new", label: "Create Order" },
      { to: "/sales", label: "Order History", end: true },
    ],
  },
  {
    label: "Purchases",
    icon: "shopping_cart",
    items: [
      { to: "/purchases/new", label: "Add Purchase" },
      { to: "/purchases", label: "Purchase History", end: true },
    ],
  },
  {
    label: "Payments",
    icon: "payments",
    items: [
      { to: "/payments/customers", label: "Customer Payments" },
      { to: "/payments/vendors", label: "Vendor Payments" },
    ],
  },
  {
    label: "Expenses",
    icon: "receipt_long",
    items: [
      { to: "/expenses/new", label: "Add Expense" },
      { to: "/expenses", label: "Expense History", end: true },
    ],
  },
  {
    label: "Reports",
    icon: "monitoring",
    items: [
      { to: "/reports/sales", label: "Sales" },
      { to: "/reports/purchases", label: "Purchases" },
      { to: "/reports/outstanding", label: "Outstanding" },
      { to: "/reports/profit", label: "Profit" },
    ],
  },
];

const matches = (item: NavItem, pathname: string) =>
  item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`);

function currentPage(pathname: string): { group: string; page: string } {
  for (const g of NAV) {
    // Most specific first: /sales/new before /sales.
    const item = [...g.items].sort((a, b) => b.to.length - a.to.length).find((i) => matches(i, pathname));
    if (item) return { group: g.label, page: item.label };
  }
  if (pathname.startsWith("/sales/")) return { group: "Sales", page: "Edit Order" };
  if (pathname.startsWith("/account")) return { group: "Account", page: "Settings" };
  return { group: "", page: "" };
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { pathname } = useLocation();
  return (
    <>
      <div className="h-16 flex items-center px-5 gap-3 shrink-0">
        <LogoMark size={32} />
        <div>
          <p className="text-surface-container-lowest font-bold text-lg leading-none">{APP_NAME}</p>
          <p className="text-[10px] text-surface-variant font-medium tracking-wider uppercase">Trading ERP</p>
        </div>
      </div>
      <nav className="flex-1 mt-1 pb-6 overflow-y-auto overflow-x-hidden scrollbar-hidden" aria-label="Main navigation">
        {NAV.map((g) => {
          const groupActive = g.items.some((i) => matches(i, pathname));
          const single = g.items.length === 1;
          if (single) {
            const item = g.items[0];
            return (
              <NavLink
                key={g.label}
                to={item.to}
                end={item.end}
                onClick={onNavigate}
                className={({ isActive }) =>
                  clsx(
                    "flex items-center gap-3 px-5 py-2.5 border-l-4 transition-colors",
                    isActive
                      ? "text-on-primary-container bg-primary border-primary"
                      : "text-surface-variant border-transparent hover:text-surface-container-lowest hover:bg-white/5",
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon name={g.icon} size={20} filled={isActive} />
                    <span className="text-body-medium">{g.label}</span>
                  </>
                )}
              </NavLink>
            );
          }
          return (
            <div key={g.label} className="mt-1">
              <p
                className={clsx(
                  "flex items-center gap-3 px-5 pt-2.5 pb-1 border-l-4 border-transparent",
                  groupActive ? "text-surface-container-lowest" : "text-surface-variant",
                )}
              >
                <Icon name={g.icon} size={20} filled={groupActive} />
                <span className="text-body-medium">{g.label}</span>
              </p>
              {g.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    clsx(
                      "block pl-[52px] pr-4 py-1.5 border-l-4 text-[13px] transition-colors",
                      isActive
                        ? "text-on-primary-container bg-primary border-primary font-semibold"
                        : "text-surface-variant/80 border-transparent hover:text-surface-container-lowest hover:bg-white/5",
                    )
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </div>
          );
        })}
      </nav>
    </>
  );
}

function Sidebar({ mobileOpen, onClose }: { mobileOpen: boolean; onClose: () => void }) {
  return (
    <>
      <aside className="hidden lg:flex fixed left-0 top-0 h-full w-sidebar-width-expanded z-rail flex-col bg-on-background shadow-xl">
        <SidebarContent />
      </aside>

      <div
        className={clsx(
          "lg:hidden fixed inset-0 z-backdrop transition-opacity duration-200 bg-inverse-surface/40 backdrop-blur-[3px]",
          mobileOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={onClose}
        aria-hidden
      />
      <aside
        className={clsx(
          "lg:hidden fixed left-0 top-0 h-full w-[260px] z-drawer bg-on-background shadow-xl flex flex-col transition-transform duration-300",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <SidebarContent onNavigate={onClose} />
      </aside>
    </>
  );
}

function Topbar({ onOpenNav }: { onOpenNav: () => void }) {
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  const { group, page } = currentPage(pathname);

  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [menuOpen]);

  return (
    <header className="no-print fixed top-0 right-0 left-0 lg:left-sidebar-width-expanded h-topbar-height z-topbar bg-surface/95 backdrop-blur border-b border-outline-variant flex items-center gap-3 px-4 lg:px-6">
      <button onClick={onOpenNav} className="lg:hidden -ml-1 p-2 rounded-lg text-on-surface-variant hover:bg-surface-container" aria-label="Open navigation">
        <Icon name="menu" size={22} />
      </button>
      <p className="flex-1 min-w-0 text-body-medium font-semibold text-on-surface truncate lg:hidden">{page}</p>
      <nav className="hidden lg:flex flex-1 items-center text-helper-text font-medium text-on-surface-variant" aria-label="Breadcrumb">
        <span>{group}</span>
        {group !== page && (
          <>
            <Icon name="chevron_right" className="mx-2" size={16} />
            <span className="text-primary font-bold">{page}</span>
          </>
        )}
      </nav>

      <Link to="/sales/new" className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-primary text-on-primary text-body-medium hover:bg-on-primary-fixed-variant">
        <Icon name="add" size={18} />
        New order
      </Link>

      <div className="relative" ref={menuRef}>
        <button
          onClick={() => setMenuOpen((v) => !v)}
          className="flex items-center gap-3 p-1 pl-2 rounded-lg hover:bg-surface-container transition-colors"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
        >
          <span className="hidden sm:block text-right leading-tight">
            <span className="block text-body-medium font-semibold text-on-surface">{user?.name}</span>
            <span className="block text-helper-text text-on-surface-variant">Administrator</span>
          </span>
          <span className="w-9 h-9 rounded-full bg-primary-container text-on-primary-container grid place-items-center text-body-medium font-semibold">
            {user?.name?.charAt(0).toUpperCase() ?? "?"}
          </span>
        </button>
        {menuOpen && (
          <div role="menu" className="absolute right-0 mt-2 w-56 rounded-xl bg-surface-container-lowest border border-outline-variant shadow-drawer overflow-hidden">
            <Link to="/account" onClick={() => setMenuOpen(false)} className="flex items-center gap-3 px-4 py-2.5 text-body-main hover:bg-surface-container" role="menuitem">
              <Icon name="account_circle" size={18} />
              Account
            </Link>
            <button
              onClick={() => logout("Signed out")}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-body-main text-error hover:bg-error-container/40"
              role="menuitem"
            >
              <Icon name="logout" size={18} />
              Sign out
            </button>
          </div>
        )}
      </div>
    </header>
  );
}

export function AppShell() {
  const [navOpen, setNavOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setNavOpen(false), [pathname]);

  return (
    <div className="min-h-full bg-background">
      <div className="no-print">
        <Sidebar mobileOpen={navOpen} onClose={() => setNavOpen(false)} />
      </div>
      <Topbar onOpenNav={() => setNavOpen(true)} />
      <main className="lg:ml-sidebar-width-expanded pt-topbar-height min-h-screen">
        <div className="mx-auto max-w-[1440px] p-4 sm:p-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
