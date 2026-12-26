import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { LogOut, Menu, X } from "lucide-react";
import { toast } from "sonner";

export default function Navigation() {
  const [isOpen, setIsOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const toggleSidebar = () => {
    setIsOpen(!isOpen);
  };

  // Disable page scroll when sidebar is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }

    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  const isActive = (path: string) => location.pathname === path;

  const handleLogout = async () => {
    try {
      await logout();
      toast.success("Logged out successfully");
      // Wait a tick to ensure auth state is updated before navigation
      setTimeout(() => {
        navigate("/login");
      }, 0);
    } catch (error) {
      toast.error("Failed to logout");
    }
  };

  const navItems = [
    { label: "Schedule", path: "/schedule" },
    { label: "Monthly Plan", path: "/monthly-plan" },
    { label: "Welcome Sheet", path: "/arrival" },
    { label: "Daily Sheet", path: "/summary" },
    ...(user?.role === "admin" ? [
      { label: "Invoices", path: "/invoices" },
      { label: "Staff Management", path: "/staff" },
      { label: "Email Settings", path: "/email-settings" },
    ] : []),
  ];
  const currentPageLabel = navItems.find((item) => isActive(item.path))?.label || "Operations";

  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 w-full items-center gap-3 border-b border-slate-200 bg-white/95 px-3 shadow-sm backdrop-blur sm:px-6">
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={isOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={isOpen}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 hover:text-sky-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
        >
          {isOpen ? <X size={19} /> : <Menu size={19} />}
        </button>
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="whitespace-nowrap text-sm font-bold tracking-tight text-slate-900 sm:text-base">Tour Manager</span>
          <span className="text-slate-300">/</span>
          <span className="truncate text-sm font-medium text-slate-500">{currentPageLabel}</span>
        </div>
        {user && <span className="ml-auto hidden max-w-52 truncate text-xs font-medium text-slate-500 sm:block">{user.name}</span>}
      </header>

      {/* Sidebar Overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50"
          onClick={() => setIsOpen(false)}
          style={{ userSelect: "none", zIndex: 35 }}
        />
      )}

      {/* Sidebar */}
      <div
        className={`fixed left-0 top-0 h-dvh w-64 bg-white dark:bg-slate-900 shadow-xl transition-transform duration-300 ease-in-out flex flex-col ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
        style={{ zIndex: 40 }}
      >
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-20 pb-4 space-y-2">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-8">
            Tour Manager
          </h2>
          <nav className="space-y-2">
            {navItems.map((item) => (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setIsOpen(false)}
                className={`block px-4 py-3 rounded-lg transition-colors ${
                  isActive(item.path)
                    ? "bg-blue-600 text-white"
                    : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        {/* User Info and Logout */}
        {user && (
          <div className="shrink-0 p-4 border-t border-slate-200 dark:border-slate-700 space-y-3">
            <div className="bg-slate-50 dark:bg-slate-800 p-4 rounded-lg">
              <p className="text-xs text-slate-600 dark:text-slate-400 mb-1">Logged in as</p>
              <p className="font-semibold text-slate-900 dark:text-white text-sm">{user.name}</p>
              <p className="text-xs text-slate-600 dark:text-slate-400">{user.email}</p>
              <span className={`inline-block mt-2 px-2 py-1 rounded text-xs font-semibold ${
                user.role === "admin"
                  ? "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200"
                  : "bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200"
              }`}>
                {user.role}
              </span>
            </div>
            <Button
              onClick={handleLogout}
              className="w-full bg-red-600 hover:bg-red-700 text-white font-semibold py-2 rounded-lg flex items-center justify-center gap-2"
            >
              <LogOut size={18} /> Logout
            </Button>
          </div>
        )}
      </div>
    </>
  );
}
