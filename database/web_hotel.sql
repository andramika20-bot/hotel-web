CREATE DATABASE IF NOT EXISTS web_hotel
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE web_hotel;

CREATE TABLE IF NOT EXISTS users (
  id INT NOT NULL AUTO_INCREMENT,
  nama VARCHAR(100) NOT NULL,
  username VARCHAR(50) NOT NULL,
  email VARCHAR(254) NULL,
  password VARCHAR(255) NOT NULL,
  role ENUM('admin', 'manager', 'resepsionis') NOT NULL,
  status ENUM('menunggu', 'aktif', 'ditolak', 'nonaktif') NOT NULL DEFAULT 'aktif',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  session_version INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_username (username),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS registration_rate_limits (
  ip_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  window_started_at DATETIME NOT NULL,
  attempt_count TINYINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (ip_hash)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS kamar (
  id INT NOT NULL AUTO_INCREMENT,
  nomor_kamar VARCHAR(10) NOT NULL,
  tipe VARCHAR(50) NOT NULL,
  harga INT NOT NULL,
  status ENUM('tersedia', 'terisi', 'maintenance') NOT NULL DEFAULT 'tersedia',
  foto VARCHAR(255) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_kamar_nomor (nomor_kamar)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS booking (
  id INT NOT NULL AUTO_INCREMENT,
  kamar_id INT NOT NULL,
  nama_tamu VARCHAR(100) NOT NULL,
  no_hp VARCHAR(30) NOT NULL,
  tgl_checkin DATE NOT NULL,
  tgl_checkout DATE NOT NULL,
  total_harga INT NOT NULL,
  status_pembayaran ENUM('belum_bayar', 'sebagian', 'lunas') NOT NULL DEFAULT 'belum_bayar',
  discount_amount INT NOT NULL DEFAULT 0,
  status ENUM('aktif', 'selesai', 'batal') NOT NULL DEFAULT 'aktif',
  checked_in_at DATETIME NULL,
  dibuat_oleh INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_booking_kamar_status (kamar_id, status),
  KEY idx_booking_status (status),
  CONSTRAINT fk_booking_kamar FOREIGN KEY (kamar_id) REFERENCES kamar (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_booking_user FOREIGN KEY (dibuat_oleh) REFERENCES users (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT chk_booking_dates CHECK (tgl_checkout > tgl_checkin)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS pembayaran (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_id INT NOT NULL,
  jumlah INT UNSIGNED NOT NULL,
  metode ENUM('tunai', 'transfer', 'qris', 'kartu') NOT NULL,
  tipe ENUM('deposit', 'pelunasan', 'refund') NOT NULL,
  referensi VARCHAR(120) NULL,
  catatan VARCHAR(500) NULL,
  dibuat_oleh INT NOT NULL,
  dibuat_pada TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_pembayaran_booking_dibuat (booking_id, dibuat_pada),
  KEY idx_pembayaran_dibuat_metode (dibuat_pada, metode),
  CONSTRAINT fk_pembayaran_booking FOREIGN KEY (booking_id) REFERENCES booking (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_pembayaran_user FOREIGN KEY (dibuat_oleh) REFERENCES users (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT chk_pembayaran_jumlah CHECK (jumlah > 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS review (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_id INT NOT NULL,
  kamar_id INT NOT NULL,
  rating TINYINT UNSIGNED NOT NULL,
  komentar VARCHAR(500) NULL,
  nama_tamu VARCHAR(100) NOT NULL,
  status ENUM('tampil', 'disembunyikan') NOT NULL DEFAULT 'tampil',
  dibuat_oleh INT NOT NULL,
  dibuat_pada TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_review_booking (booking_id),
  KEY idx_review_status_dibuat (status, dibuat_pada),
  KEY idx_review_kamar_status (kamar_id, status),
  CONSTRAINT fk_review_booking FOREIGN KEY (booking_id) REFERENCES booking (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_review_kamar FOREIGN KEY (kamar_id) REFERENCES kamar (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_review_user FOREIGN KEY (dibuat_oleh) REFERENCES users (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT chk_review_rating CHECK (rating BETWEEN 1 AND 5)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS activity_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  actor_id INT NULL,
  actor_name VARCHAR(100) NOT NULL,
  action VARCHAR(60) NOT NULL,
  target_type VARCHAR(60) NOT NULL,
  target_id INT NULL,
  details VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_activity_logs_created_at (created_at),
  KEY idx_activity_logs_actor_id (actor_id)
) ENGINE=InnoDB;

INSERT IGNORE INTO kamar (nomor_kamar, tipe, harga, status) VALUES
  ('101', 'Standard', 350000, 'tersedia'),
  ('102', 'Standard', 350000, 'tersedia'),
  ('201', 'Deluxe', 550000, 'tersedia'),
  ('301', 'Suite', 900000, 'tersedia');
