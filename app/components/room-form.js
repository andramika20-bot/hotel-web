"use client";

import Image from "next/image";
import { ImagePlus } from "lucide-react";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { getRoomImage, getRoomType, ROOM_TYPES } from "../lib/room-types";

function SaveButton({ editing }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending}>
      {pending ? "Menyimpan..." : editing ? "Simpan perubahan" : "Simpan kamar"}
    </button>
  );
}

export default function RoomForm({ action, room = null }) {
  const [type, setType] = useState(getRoomType(room?.tipe)?.type || ROOM_TYPES[0].type);
  const [preview, setPreview] = useState(null);

  const savedPhoto = getRoomType(room?.tipe)?.type === type ? room?.foto : null;
  const image = preview || savedPhoto || getRoomImage(type);

  return (
    <form action={action} encType="multipart/form-data">
      {room && <input type="hidden" name="id" value={room.id} />}
      <div className="form-grid">
        <div className="field">
          <label htmlFor="nomor_kamar">Nomor kamar</label>
          <input id="nomor_kamar" name="nomor_kamar" defaultValue={room?.nomor_kamar} required maxLength={10} />
        </div>
        <div className="field">
          <label htmlFor="tipe">Tipe kamar</label>
          <select id="tipe" name="tipe" value={type} onChange={(event) => setType(event.target.value)} required>
            {ROOM_TYPES.map((roomType) => (
              <option value={roomType.type} key={roomType.type}>{roomType.label}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="harga">Harga per malam (Rp)</label>
          <input id="harga" name="harga" type="number" min="1" step="1" defaultValue={room?.harga} required />
        </div>
        {room && (
          <div className="field">
            <label htmlFor="status">Status kamar</label>
            <select id="status" name="status" defaultValue={room.status} required>
              <option value="tersedia">Tersedia</option>
              <option value="terisi">Terisi</option>
              <option value="maintenance">Perawatan</option>
            </select>
          </div>
        )}
        <div className="field full">
          <label htmlFor="foto">Foto kamar (JPG, PNG, atau WEBP; maks. 2 MB)</label>
          <input
            id="foto"
            name="foto"
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) {
                setPreview(null);
                return;
              }
              const reader = new FileReader();
              reader.onload = () => setPreview(String(reader.result));
              reader.readAsDataURL(file);
            }}
          />
        </div>
      </div>
      <div className="room-preview">
        <div className="room-preview-image">
          <Image
            src={image}
            alt={getRoomType(type)?.alt || `Pratinjau kamar tipe ${type}`}
            fill
            sizes="(max-width: 420px) 100vw, 360px"
            loading="eager"
            unoptimized
          />
        </div>
        <span><ImagePlus size={16} aria-hidden="true" /> Pratinjau foto kamar</span>
      </div>
      <div className="form-actions">
        <SaveButton editing={Boolean(room)} />
      </div>
    </form>
  );
}
