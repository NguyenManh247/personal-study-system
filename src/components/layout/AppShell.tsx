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
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/subjects", label: "Các môn học", icon: BookOpen },
  { href: "/review", label: "Ôn tập hôm nay", icon: CalendarClock },
  { href: "/library", label: "Kho dữ liệu", icon: Database },
  { href: "/stats", label: "Thống kê", icon: BarChart3 },
  { href: "/settings", label: "Cài đặt", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { showToast } = useToast();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [displayName, setDisplayName] = useState("Học viên cá nhân");
  const [health, setHealth] = useState<HealthState>({
    loading: true,
    configured: true,
    schemaReady: true,
    authEnabled: false,
    authenticated: true,
  });

  // Login form state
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
        setLoginError(data.error || "Đăng nhập thất bại.");
      } else {
        setPassword("");
        showToast("Đăng nhập thành công!", "success");
        await checkHealth();
      }
    } catch {
      setLoginError("Không thể kết nối máy chủ.");
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    showToast("Đã khóa phiên làm việc.", "info");
    await checkHealth();
  };

  // Loading gate
  if (health.loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-sm">Đang kết nối hệ thống học tập...</p>
        </div>
      </div>
    );
  }

  // Setup Gate when Supabase isn't configured or schema.sql hasn't been executed yet
  if (!health.configured || !health.schemaReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="card-surface w-full max-w-xl p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg font-semibold">
                {!health.configured
                  ? "Chưa kết nối cơ sở dữ liệu Supabase"
                  : "Chưa khởi tạo bảng dữ liệu trên Supabase"}
              </h1>
              <p className="text-sm text-muted-foreground">
                Hoàn tất 2 bước dưới đây để kích hoạt Personal Study System.
              </p>
            </div>
          </div>

          <div className="mt-6 space-y-4 text-sm">
            <div className="rounded-lg border border-border bg-muted/40 p-4">
              <p className="font-semibold">
                Bước 1: Dán mã Supabase vào tệp <code className="rounded bg-muted px-1.5 py-0.5">.env.local</code>
              </p>
              <p className="mt-1 text-muted-foreground">
                Trong Supabase Dashboard → <strong>API Keys</strong>, lấy <strong>Project URL</strong> và <strong>Secret Key / service_role key</strong> dán vào:
              </p>
              <pre className="mt-2 overflow-x-auto rounded-md bg-slate-900 p-3 text-xs text-slate-100">
{`SUPABASE_URL=https://vazlcjaaijsgipljxtws.supabase.co
SUPABASE_SERVICE_ROLE_KEY=dán_mã_secret_key_của_bạn_vào_đây
APP_PASSWORD=mật_khẩu_cá_nhân_tùy_chọn
GEMINI_API_KEY=mã_gemini_miễn_phí_nếu_có`}
              </pre>
            </div>

            <div className="rounded-lg border border-border bg-muted/40 p-4">
              <p className="font-semibold">
                Bước 2: Chạy tệp <code className="rounded bg-muted px-1.5 py-0.5">supabase/schema.sql</code>
              </p>
              <p className="mt-1 text-muted-foreground">
                Mở <strong>SQL Editor</strong> ở thanh menu trái của Supabase → bấm <strong>New query</strong> → dán toàn bộ nội dung tệp <code>supabase/schema.sql</code> → bấm <strong>Run</strong>.
              </p>
              {health.schemaError && (
                <p className="mt-2 text-xs text-red-600 dark:text-red-400">
                  Chi tiết từ Supabase: {health.schemaError}
                </p>
              )}
            </div>
          </div>

          <div className="mt-6 flex justify-end">
            <button onClick={checkHealth} className="btn-primary">
              <RefreshCw className="h-4 w-4" />
              Kiểm tra lại kết nối
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Personal Password Lock Screen
  if (health.authEnabled && !health.authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="card-surface w-full max-w-sm p-6 sm:p-8">
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Lock className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-lg font-semibold">Personal Study System</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Nhập mật khẩu cá nhân để mở không gian ôn thi của bạn.
            </p>
          </div>
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Mật khẩu truy cập
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu..."
                className="input-field"
                autoFocus
                required
              />
            </div>
            {loginError && (
              <p className="text-xs font-medium text-red-600 dark:text-red-400">
                {loginError}
              </p>
            )}
            <button
              type="submit"
              disabled={loginLoading}
              className="btn-primary w-full"
            >
              {loginLoading ? "Đang xác thực..." : "Mở khóa hệ thống"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-card lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-border px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight">
              Personal Study
            </p>
            <p className="truncate text-xs text-muted-foreground">
              Active Recall & FSRS
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-border p-4">
          <div className="flex items-center justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold">{displayName}</p>
              <p className="text-[11px] text-muted-foreground">
                FSRS v5 • Supabase
              </p>
            </div>
            {health.authEnabled && (
              <button
                onClick={handleLogout}
                title="Khóa phiên đăng nhập"
                className="rounded-md p-1.5 text-muted-foreground hover:bg-background hover:text-foreground"
              >
                <LogOut className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 flex w-64 flex-col bg-card shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-border px-4">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <GraduationCap className="h-4 w-4" />
                </div>
                <span className="text-sm font-semibold">Personal Study</span>
              </div>
              <button
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 hover:bg-muted"
                aria-label="Đóng menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-3">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                      active
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-card/85 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-muted-foreground hover:bg-muted lg:hidden"
              aria-label="Mở menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h2 className="text-sm font-semibold sm:text-base">
                Personal Study System
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <span className="hidden text-xs text-muted-foreground sm:inline">
              {displayName}
            </span>
            <button
              onClick={toggleTheme}
              className="rounded-lg border border-border p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              title={darkMode ? "Chuyển sang giao diện sáng" : "Chuyển sang Dark Mode"}
              aria-label="Đổi giao diện sáng/tối"
            >
              {darkMode ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
