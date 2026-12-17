import { redirect } from "next/navigation";
import { login } from "../actions/auth";
import BrandPanel from "../components/brand-panel";
import LoginForm from "../components/login-form";
import { getLoginRoomShowcase } from "../data/room-showcase";
import { getSession } from "../lib/auth";
import { isPublicRegistrationEnabled } from "../lib/registration-config";

export default async function LoginPage() {
  const session = await getSession();
  if (session) redirect("/dashboard");
  const rooms = await getLoginRoomShowcase();
  const registrationEnabled = isPublicRegistrationEnabled();

  return (
    <main className="login-page">
      <BrandPanel rooms={rooms} />
      <section className="login-form-area" aria-labelledby="login-heading">
        <div className="login-card">
          <p className="eyebrow">Selamat datang kembali</p>
          <h2 id="login-heading">Masuk ke akun</h2>
          <p className="subtitle">Masukkan username dan password untuk melanjutkan.</p>
          <LoginForm action={login} />
          {registrationEnabled && (
            <p className="auth-switch">Belum punya akun? <a href="/register">Daftar</a></p>
          )}
          <p className="login-hint">Akses khusus untuk tim Hotel Arunika.</p>
        </div>
      </section>
    </main>
  );
}
