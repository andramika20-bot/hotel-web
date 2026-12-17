import Link from "next/link";
import { createRoom } from "../../../actions";
import RoomForm from "../../../components/room-form";
import { requirePermission } from "../../../lib/auth";

export default async function AddRoomPage() {
  await requirePermission("rooms:create");
  return (
    <>
      <div className="page-heading"><div><p className="eyebrow">Inventaris</p><h1>Tambah Kamar</h1><p className="subtitle">Masukkan informasi kamar baru.</p></div></div>
      <section className="card form-card">
        <RoomForm action={createRoom} />
        <div className="form-actions"><Link className="button secondary" href="/kamar">Batal</Link></div>
      </section>
    </>
  );
}
