import Link from "next/link";
import { notFound } from "next/navigation";
import { updateRoom } from "../../../../actions";
import RoomForm from "../../../../components/room-form";
import { requirePermission } from "../../../../lib/auth";
import pool from "../../../../lib/db";

export default async function EditRoomPage({ params }) {
  await requirePermission("rooms:edit");
  const { id } = await params;
  const [rows] = await pool.execute(
    "SELECT id, nomor_kamar, tipe, harga, status, foto FROM kamar WHERE id = ? LIMIT 1",
    [id],
  );
  const room = rows[0];
  if (!room) notFound();

  return (
    <>
      <div className="page-heading"><div><p className="eyebrow">Inventaris</p><h1>Edit Kamar {room.nomor_kamar}</h1><p className="subtitle">Perbarui informasi dan status kamar.</p></div></div>
      <section className="card form-card">
        <RoomForm action={updateRoom} room={room} />
        <div className="form-actions"><Link className="button secondary" href="/kamar">Batal</Link></div>
      </section>
    </>
  );
}
