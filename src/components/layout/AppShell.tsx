"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  BookOpen,
  CalendarClock,
  Database,
  BarChart3,
  Settings,
  Menu,
  X,
  Moon,
  Sun,
  Lock,
  LogOut,
  GraduationCap,
  RefreshCw,
  AlertTriangle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/ui/ToastProvider";

interface HealthState {
  loading: boolean;
  configured: boolean;
  schemaReady: boolean;
  schemaError?: string;
  authEnabled: boolean;
  authenticated: boolean;
}

const NAV_ITEMS = [
  { href: "/", label: "Tổng quan", icon: LayoutDashboard },
  { href: "/subjects", label: "Môn học", icon: BookOpen },
  { href: "/review", label: "Ôn hôm nay", icon: CalendarClock },
  { href: "/library", label: "Kho dữ liệu", icon: Database },
  { href: "/stats", label: "Thống kê", icon: BarChart3 },
  { href: "/settings", label: "Cài đặt", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { showToast } = useToast();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [displayName, setDisplayName] = useState("Cá nhân");
  const [health, setHealth] = useState<HealthState>({
    loading: true,
    configured: true,
    schemaReady: true,
    authEnabled: false,
    authenticated: true,
  });

  const [password, setPassword] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState("");

  const checkHealth = async () => {
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      const data = await res.json();
      setHealth({
        loading: false,
        configured: Boolean(data.configured),
        schemaReady: Boolean(data.schemaReady),
        schemaError: data.schemaError,
        authEnabled: Boolean(data.authEnabled),
        authenticated: Boolean(data.authenticated),
      });

      if (data.ok && data.authenticated) {
        const sRes = await fetch("/api/settings");
        if (sRes.ok) {
          const sData = await sRes.json();
          if (sData.settings?.display_name) {
            setDisplayName(sData.settings.display_name);
          }
        }
      }
    } catch {
      setHealth((prev) => ({ ...prev, loading: false }));
    }
  };

  useEffect(() => {
    const saved = localStorage.getItem("pss_theme");
    const isDark = saved === "dark";
    setDarkMode(isDark);
    document.documentElement.classList.toggle("dark", isDark);
    checkHealth();
  }, []);

  const toggleTheme = () => {
    const next = !darkMode;
    setDarkMode(next);
    localStorage.setItem("pss_theme", next ? "dark" : "light");
    document.documentElement.classList.toggle("dark", next);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginLoading(true);
    setLoginError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || "Sai mật khẩu.");
      } else {
        setPassword("");
        showToast("Đã mở khóa.", "success");
        await checkHealth();
      }
    } catch {
      setLoginError("Lỗi kết nối.");
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    showToast("Đã khóa.", "info");
    await checkHealth();
  };

  if (health.loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-brand-cyan border-t-transparent" />
      </div>
    );
  }

  if (!health.configured || !health.schemaReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="card-surface w-full max-w-lg p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-rust/15 text-brand-rust">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold">
                {!health.configured
                  ? "Chưa cấu hình Supabase"
                  : "Chưa khởi tạo bảng Supabase"}
              </h1>
              <p className="text-xs text-muted-foreground">
                Kiểm tra lại biến môi trường và tệp supabase/schema.sql.
              </p>
            </div>
          </div>
          {health.schemaError && (
            <p className="mt-4 rounded-xl bg-brand-rust/10 p-3 text-xs text-brand-rust">
              {health.schemaError}
            </p>
          )}
          <div className="mt-5 flex justify-end">
            <button onClick={checkHealth} className="btn-primary">
              <RefreshCw className="h-4 w-4" />
              Thử lại
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (health.authEnabled && !health.authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-brand-deep p-4">
        <div className="w-full max-w-sm rounded-2xl border border-brand-ice/20 bg-card p-7 shadow-xl">
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-teal text-brand-ice">
              <Lock className="h-5 w-5" />
            </div>
            <h1 className="mt-3 text-lg font-semibold">Study System</h1>
          </div>
          <form onSubmit={handleLogin} className="space-y-3.5">
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Nhập mật khẩu..."
              className="input-field"
              autoFocus
              required
            />
            {loginError && (
              <p className="text-xs font-medium text-brand-rust">{loginError}</p>
            )}
            <button
              type="submit"
              disabled={loginLoading}
              className="btn-primary w-full"
            >
              {loginLoading ? "Đang mở..." : "Đăng nhập"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const renderNavLinks = (closeOnClick = false) =>
    NAV_ITEMS.map((item) => {
      const Icon = item.icon;
      const active =
        item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
      return (
        <Link
          key={item.href}
          href={item.href}
          onClick={closeOnClick ? () => setMobileOpen(false) : undefined}
          className={cn(
            "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors",
            active
              ? "bg-brand-cyan text-brand-deep font-semibold shadow-sm"
              : "text-brand-ice/80 hover:bg-brand-teal hover:text-white"
          )}
        >
          <Icon className="h-4 w-4 shrink-0" />
          <span>{item.label}</span>
        </Link>
      );
    });

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Deep-Teal Brand Sidebar */}
      <aside className="hidden w-56 shrink-0 flex-col bg-brand-deep text-brand-ice lg:flex">
        <div className="flex h-16 items-center gap-2.5 px-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-cyan text-brand-deep">
            <GraduationCap className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-white">
            Study System
          </span>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-2">{renderNavLinks()}</nav>

        <div className="border-t border-white/10 p-3">
          <div className="flex items-center justify-between gap-2 rounded-xl bg-brand-teal/60 px-3 py-2">
            <span className="truncate text-xs font-medium text-brand-ice">
              {displayName}
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={toggleTheme}
                className="rounded-lg p-1.5 text-brand-ice/80 hover:bg-white/10 hover:text-white"
                title="Đổi giao diện sáng/tối"
              >
                {darkMode ? (
                  <Sun className="h-3.5 w-3.5" />
                ) : (
                  <Moon className="h-3.5 w-3.5" />
                )}
              </button>
              {health.authEnabled && (
                <button
                  onClick={handleLogout}
                  title="Khóa"
                  className="rounded-lg p-1.5 text-brand-ice/80 hover:bg-white/10 hover:text-white"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-brand-deep/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 flex w-60 flex-col bg-brand-deep text-brand-ice shadow-xl">
            <div className="flex h-14 items-center justify-between px-4">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-cyan text-brand-deep">
                  <GraduationCap className="h-4 w-4" />
                </div>
                <span className="text-sm font-semibold text-white">
                  Study System
                </span>
              </div>
              <button
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 text-brand-ice hover:bg-brand-teal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-3">{renderNavLinks(true)}</nav>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact Mobile Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-card/90 px-4 backdrop-blur-md lg:hidden">
          <button
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-2 text-foreground hover:bg-muted"
            aria-label="Menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-semibold">Study System</span>
          <button
            onClick={toggleTheme}
            className="rounded-lg p-2 text-muted-foreground hover:bg-muted"
            aria-label="Theme"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
