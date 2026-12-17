import Link from "next/link";

export default function ForbiddenPage() {
  return (
    <section className="forbidden-page">
      <section className="card">
        <p className="eyebrow">Akses terbatas</p>
        <h1>Anda tidak memiliki akses</h1>
        <p className="subtitle">Akun Anda tidak memiliki izin untuk membuka halaman ini.</p>
        <Link className="button" href="/dashboard">Kembali ke dashboard</Link>
      </section>
    </section>
  );
}
