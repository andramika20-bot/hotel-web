// Keep fallback prices aligned with the initial data in database/web_hotel.sql.
export const ROOM_TYPES = [
  {
    type: "Standard",
    label: "Standard",
    seedPrice: 350000,
    image: "/images/rooms/standard.jpg",
    alt: "Kamar Standard dengan tempat tidur double dan dekorasi sederhana",
  },
  {
    type: "Deluxe",
    label: "Deluxe",
    seedPrice: 550000,
    image: "/images/rooms/deluxe.jpg",
    alt: "Kamar Deluxe dengan tempat tidur besar dan pencahayaan hangat",
  },
  {
    type: "Suite",
    label: "Suite",
    seedPrice: 900000,
    image: "/images/rooms/suite.jpg",
    alt: "Kamar Suite dengan tempat tidur dan area duduk yang nyaman",
  },
];

function normalizeType(type) {
  return String(type ?? "").trim().toLocaleLowerCase("id-ID");
}

export function getRoomType(type) {
  const normalizedType = normalizeType(type);
  return ROOM_TYPES.find((roomType) => normalizeType(roomType.type) === normalizedType) || null;
}

export function getRoomImage(type) {
  return getRoomType(type)?.image || ROOM_TYPES[0].image;
}

export function getSeedRoomCatalog() {
  return ROOM_TYPES.map(({ type, label, seedPrice, image, alt }) => ({
    type,
    label,
    price: seedPrice,
    image,
    alt,
  })).sort((a, b) => a.price - b.price);
}

export function getRepresentativeRoomsByType(rooms) {
  const groupedRooms = new Map();

  for (const room of rooms) {
    const type = getRoomType(room.tipe)?.type;
    const price = Number(room.harga);
    if (!type || !Number.isFinite(price)) continue;

    const group = groupedRooms.get(type);
    if (!group) {
      groupedRooms.set(type, { room, minPrice: price });
      continue;
    }

    group.minPrice = Math.min(group.minPrice, price);
    const candidateIsAvailable = room.status === "tersedia";
    const currentIsAvailable = group.room.status === "tersedia";
    if (
      (candidateIsAvailable && !currentIsAvailable) ||
      (candidateIsAvailable === currentIsAvailable && price < Number(group.room.harga))
    ) {
      group.room = room;
    }
  }

  return [...groupedRooms.values()]
    .sort((a, b) => a.minPrice - b.minPrice)
    .map(({ room, minPrice }) => ({ ...room, startingPrice: minPrice }));
}
