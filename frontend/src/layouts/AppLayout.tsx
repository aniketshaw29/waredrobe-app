import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  Bookmark,
  Layers,
  LayoutDashboard,
  Menu,
  Plus,
  Settings,
  Shirt,
  Sparkles,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/wardrobe", label: "My Wardrobe", icon: Shirt },
  { to: "/add", label: "Add Clothing", icon: Plus },
  { to: "/stylist", label: "AI Stylist", icon: Sparkles },
  { to: "/builder", label: "Outfit Builder", icon: Layers },
  { to: "/outfits", label: "Saved Outfits", icon: Bookmark },
  { to: "/settings", label: "Settings", icon: Settings },
];

function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className={cn("select-none", compact && "pl-1")}>
      <div className="flex items-baseline gap-2">
        <span className="font-display text-[32px] leading-none tracking-tight text-foreground">
          Vestiaire
        </span>
        <span className="h-1.5 w-1.5 rounded-full bg-foreground/80" />
      </div>
      <p className="mt-1.5 text-[10px] font-medium uppercase tracking-[0.24em] text-muted-foreground">
        Personal Wardrobe
      </p>
    </div>
  );
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="flex flex-1 flex-col gap-1" aria-label="Main navigation">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                "group flex items-center gap-3 rounded-md px-3 py-2.5 text-[13.5px] font-medium tracking-[-0.01em] transition-all duration-200",
                isActive
                  ? "bg-foreground text-background shadow-sm"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              )
            }
          >
            {({ isActive }) => (
              <>
                <Icon
                  className={cn(
                    "h-[17px] w-[17px] shrink-0 transition-colors",
                    isActive ? "text-background" : "text-muted-foreground group-hover:text-foreground"
                  )}
                />
                <span>{item.label}</span>
              </>
            )}
          </NavLink>
        );
      })}
    </nav>
  );
}

function SidebarInner({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-8 pt-7">
        <BrandMark compact />
      </div>
      <div className="flex-1 overflow-y-auto px-3">
        <NavList onNavigate={onNavigate} />
      </div>
      <div className="border-t px-5 py-5">
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Local-first &amp; private.
          <br />
          Your wardrobe stays on this device.
        </p>
      </div>
    </div>
  );
}

export function AppLayout() {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    setMobileOpen(false);
  }, [location.pathname]);

  return (
    <div className="min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] border-r border-border/80 bg-background lg:block">
        <SidebarInner />
      </aside>

      {/* Mobile header */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border/80 bg-background/85 px-5 backdrop-blur-md lg:hidden">
        <BrandMark />
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger asChild>
            <button
              type="button"
              aria-label="Open navigation"
              className="flex h-10 w-10 items-center justify-center rounded-md border bg-card text-foreground shadow-sm"
            >
              <Menu className="h-5 w-5" />
            </button>
          </SheetTrigger>
          <SheetContent side="left" className="w-[280px] p-0">
            <SheetTitle className="sr-only">Navigation</SheetTitle>
            <SidebarInner onNavigate={() => setMobileOpen(false)} />
          </SheetContent>
        </Sheet>
      </header>

      <main className="lg:pl-[248px]">
        <div className="mx-auto w-full max-w-[1400px] px-5 pb-20 pt-7 sm:px-8 lg:px-12 lg:pb-16 lg:pt-11">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
