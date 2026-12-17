import { redirect } from "next/navigation";
import BrandPanel from "../components/brand-panel";
import RegisterForm from "../components/register-form";
import { getLoginRoomShowcase } from "../data/room-showcase";
import { getSession } from "../lib/auth";
import { isPublicRegistrationEnabled } from "../lib/registration-config";

export default async function RegisterPage() {
  const session = await getSession();
  if (session) redirect("/dashboard");
  const rooms = await getLoginRoomShowcase();
  const registrationEnabled = isPublicRegistrationEnabled();

  return (
    <main className="login-page">
      <BrandPanel rooms={rooms} />
      <section className="login-form-area" aria-labelledby="register-heading">
        <div className="login-card register-card">
          <p className="eyebrow">Pendaftaran akun</p>
          <h2 id="register-heading">Buat akun</h2>
          <p className="subtitle">Akun baru memerlukan persetujuan administrator sebelum dapat digunakan.</p>
          {registrationEnabled ? (
            <RegisterForm />
          ) : (
            <p className="registration-closed" role="status">Pendaftaran ditutup, hubungi administrator.</p>
          )}
          <p className="auth-switch">Sudah punya akun? <a href="/login">Masuk</a></p>
        </div>
      </section>
    </main>
  );
}
