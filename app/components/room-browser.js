"use client";

import Image from "next/image";
import Link from "next/link";
import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { deleteRoom, updateRoomStatus } from "../actions";
import { getRoomImage, getRoomType, ROOM_TYPES } from "../lib/room-types";
import { can } from "../lib/permissions";
import DeleteButton from "./delete-button";

const statusNames = {
  tersedia: "Tersedia",
  terisi: "Terisi",
  maintenance: "Perawatan",
};

export default function RoomBrowser({ rooms, userRole }) {
  const canEdit = can(userRole, "rooms:edit");
  const canDelete = can(userRole, "rooms:delete");
  const canUpdateStatus = can(userRole, "rooms:update-status");
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const filteredRooms = useMemo(() => rooms.filter((room) => {
    const matchesText = `${room.nomor_kamar} ${room.tipe}`.toLowerCase().includes(query.toLowerCase());
    return matchesText && (!type || room.tipe.toLowerCase() === type.toLowerCase()) && (!status || room.status === status);
  }), [rooms, query, type, status]);

  return (
    <>
      <div className="room-filters">
        <label className="search-field">
          <Search size={18} aria-hidden="true" />
          <span className="visually-hidden">Cari kamar</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari nomor atau tipe kamar" />
        </label>
        <label>
          <span className="visually-hidden">Filter tipe</span>
          <select value={type} onChange={(event) => setType(event.target.value)}>
            <option value="">Semua tipe</option>
            {ROOM_TYPES.map((roomType) => (
              <option value={roomType.type} key={roomType.type}>{roomType.label}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="visually-hidden">Filter status</span>
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">Semua status</option>
            <option value="tersedia">Tersedia</option>
            <option value="terisi">Terisi</option>
            <option value="maintenance">Perawatan</option>
          </select>
        </label>
      </div>
      <p className="results-note">{filteredRooms.length} kamar ditemukan</p>
      {filteredRooms.length === 0 ? (
        <div className="empty-state"><span className="empty-icon"><Search size={24} /></span><strong>Tidak ada kamar yang cocok</strong><span>Coba ubah kata pencarian atau filter.</span></div>
      ) : (
        <div className="room-grid">
          {filteredRooms.map((room, index) => {
            const roomType = getRoomType(room.tipe);
            return (
              <article className="room-card" key={room.id}>
                <div className="room-card-image">
                  <Image
                    src={room.foto || getRoomImage(room.tipe)}
                    alt={roomType?.alt || `Kamar ${room.nomor_kamar}, tipe ${room.tipe}`}
                    fill
                    sizes="(max-width: 560px) 100vw, (max-width: 900px) 50vw, 33vw"
                    loading={index === 0 ? "eager" : "lazy"}
                  />
                  <span className={`badge badge-${room.status}`}>{statusNames[room.status]}</span>
                </div>
                <div className="room-card-content">
                  <div className="room-title-row"><div><p className="eyebrow">{room.tipe}</p><h3>Kamar {room.nomor_kamar}</h3></div><strong className="room-price">Rp{Number(room.harga).toLocaleString("id-ID")}<small>/malam</small></strong></div>
                  {(canEdit || canDelete || (canUpdateStatus && !canEdit)) && (
                    <div className="room-actions">
                      {canEdit && <Link className="button secondary" href={`/kamar/${room.id}/edit`}>Edit kamar</Link>}
                      {canDelete && <DeleteButton action={deleteRoom} id={room.id} />}
                      {canUpdateStatus && !canEdit && (
                        <form action={updateRoomStatus} className="room-status-form">
                          <input type="hidden" name="id" value={room.id} />
                          <label className="visually-hidden" htmlFor={`status-${room.id}`}>Ubah status kamar {room.nomor_kamar}</label>
                          <select id={`status-${room.id}`} name="status" defaultValue={room.status}>
                            <option value="tersedia">Tersedia</option>
                            <option value="terisi">Terisi</option>
                            <option value="maintenance">Perawatan</option>
                          </select>
                          <button className="secondary" type="submit">Ubah status</button>
                        </form>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
