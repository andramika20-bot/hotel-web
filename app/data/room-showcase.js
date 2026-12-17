import pool from "../lib/db";
import { getRoomImage, getRoomType, getSeedRoomCatalog } from "../lib/room-types";

export async function getLoginRoomShowcase() {
  let rows;
  try {
    [rows] = await pool.execute(`
      SELECT room_rates.tipe AS type, room_rates.price,
        review_stats.average_rating,
        review_stats.review_count,
        (
          SELECT room_photo.foto
          FROM kamar AS room_photo
          WHERE room_photo.tipe = room_rates.tipe
            AND room_photo.foto IS NOT NULL
            AND room_photo.foto <> ''
          ORDER BY room_photo.harga ASC, room_photo.id ASC
          LIMIT 1
        ) AS foto
      FROM (
        SELECT tipe, MIN(harga) AS price
        FROM kamar
        GROUP BY tipe
      ) AS room_rates
      LEFT JOIN (
        SELECT room.tipe, AVG(review.rating) AS average_rating, COUNT(*) AS review_count
        FROM review
        JOIN kamar AS room ON room.id = review.kamar_id
        WHERE review.status = 'tampil'
        GROUP BY room.tipe
      ) AS review_stats ON review_stats.tipe = room_rates.tipe
      ORDER BY room_rates.price ASC, room_rates.tipe ASC
    `);
  } catch (error) {
    console.warn("Login room showcase is using seed data because the database is unavailable.", error);
    return getSeedRoomCatalog();
  }

  const unknownTypes = rows.filter((room) => !getRoomType(room.type)).map((room) => room.type);
  if (unknownTypes.length > 0) {
    console.warn("Ignoring room types that are not in the shared room catalog.", unknownTypes);
  }

  return rows
    .flatMap((room) => {
      const definition = getRoomType(room.type);
      if (!definition) return [];
      return [{
        type: definition.type,
        label: definition.label,
        price: Number(room.price),
        image: room.foto || getRoomImage(room.type),
        alt: definition.alt,
        averageRating: room.review_count ? Number(Number(room.average_rating).toFixed(1)) : null,
        reviewCount: Number(room.review_count || 0),
      }];
    })
    .sort((a, b) => a.price - b.price);
}
