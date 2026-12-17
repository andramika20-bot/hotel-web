"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  BedDouble,
  CalendarDays,
  ChartNoAxesCombined,
  LayoutDashboard,
  LogOut,
  Menu,
  ScrollText,
  Star,
  UsersRound,
  X,
} from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { logout } from "../actions/auth";
import { can, ROLE_LABELS } from "../lib/permissions";
import Logo from "./logo";

const navigation = [
  { href: "/dashboard", title: "Dashboard", Icon: LayoutDashboard, permission: "dashboard:view" },
  { href: "/kamar", title: "Kamar", Icon: BedDouble, permission: "rooms:view" },
  { href: "/booking", title: "Booking", Icon: CalendarDays, permission: "bookings:view" },
  { href: "/review", title: "Review", Icon: Star, permission: "reviews:view" },
  { href: "/laporan", title: "Laporan", Icon: ChartNoAxesCombined, permission: "reports:view" },
  { href: "/pengguna", title: "Kelola Pengguna", Icon: UsersRound, permission: "users:view" },
  { href: "/aktivitas", title: "Log aktivitas", Icon: ScrollText, permission: "activity:view" },
];

const notices = {
  "room-created": "Kamar baru berhasil ditambahkan.",
  "room-updated": "Perubahan kamar berhasil disimpan.",
  "room-deleted": "Data kamar berhasil dihapus.",
  "booking-created": "Booking berhasil dibuat.",
  "booking-updated": "Perubahan booking berhasil disimpan.",
  "booking-checked-in": "Check-in berhasil diproses.",
  "booking-finished": "Check-out berhasil diproses.",
  "booking-cancelled": "Booking berhasil dibatalkan.",
  "payment-recorded": "Transaksi pembayaran berhasil dicatat.",
  "review-created": "Review berhasil dikirim.",
  "review-updated": "Status review berhasil diperbarui.",
  "review-deleted": "Review berhasil dihapus.",
  "user-created": "Pengguna baru berhasil ditambahkan.",
  "user-updated": "Perubahan pengguna berhasil disimpan.",
  "user-deleted": "Pengguna berhasil dihapus.",
  "user-approved": "Pendaftaran pengguna berhasil disetujui.",
  "user-rejected": "Pendaftaran pengguna berhasil ditolak.",
};

function ToastNotice({ pathname }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const notice = searchParams.get("toast");
  const toast = notices[notice] || "";

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => router.replace(pathname, { scroll: false }), 3800);
    return () => window.clearTimeout(timer);
  }, [pathname, router, toast]);

  return toast ? <div className="toast" role="status">{toast}</div> : null;
}

export default function AppShell({ user, children }) {
  const items = navigation.filter((item) => can(user.role, item.permission));
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="app-shell">
      <header className="topbar">
        <button
          type="button"
          className="menu-toggle"
          onClick={() => setMenuOpen((open) => !open)}
          aria-label={menuOpen ? "Tutup menu" : "Buka menu"}
          aria-expanded={menuOpen}
        >
          {menuOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
        <Link className="brand" href="/dashboard" aria-label="Hotel Arunika">
          <Logo theme="dark" />
        </Link>
        <div className="topbar-right">
          <div className="user-chip">
            <span className="user-avatar">{user.nama.charAt(0).toUpperCase()}</span>
            <span className="user-details">
              <strong>{user.nama}</strong>
              <span className={`role-badge role-${user.role}`}>{ROLE_LABELS[user.role]}</span>
            </span>
          </div>
          <form action={logout} className="logout-form">
            <button type="submit" className="secondary" aria-label="Keluar">
              <LogOut size={17} /><span>Keluar</span>
            </button>
          </form>
        </div>
      </header>
      {menuOpen && <button className="sidebar-backdrop" onClick={() => setMenuOpen(false)} aria-label="Tutup menu" />}
      <div className="main-layout">
        <aside className={`sidebar${menuOpen ? " sidebar-open" : ""}`}>
          <Link className="sidebar-brand" href="/dashboard" aria-label="Hotel Arunika">
            <Logo theme="dark" />
          </Link>
          <p className="sidebar-label">Menu utama</p>
          <nav className="nav-list" aria-label="Menu utama">
            {items.map(({ href, title, Icon }) => (
              <Link
                className={`nav-link${pathname === href || pathname.startsWith(`${href}/`) ? " active" : ""}`}
                href={href}
                key={href}
                onClick={() => setMenuOpen(false)}
              >
                <Icon className="nav-symbol" size={19} aria-hidden="true" />
                {title}
              </Link>
            ))}
          </nav>
          <div className="sidebar-user">
            <span className="user-avatar">{user.nama.charAt(0).toUpperCase()}</span>
            <span className="user-details"><strong>{user.nama}</strong><span className={`role-badge role-${user.role}`}>{ROLE_LABELS[user.role]}</span></span>
          </div>
        </aside>
        <main className="content">{children}</main>
      </div>
      <Suspense fallback={null}><ToastNotice pathname={pathname} /></Suspense>
    </div>
  );
}
