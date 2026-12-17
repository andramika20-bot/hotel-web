USE web_hotel;

SET @migration_sql = IF(
  (SELECT COUNT(*) FROM information_schema.columns
   WHERE table_schema = DATABASE() AND table_name = 'booking' AND column_name = 'status_pembayaran') = 0,
  'ALTER TABLE booking ADD COLUMN status_pembayaran ENUM(''belum_bayar'', ''sebagian'', ''lunas'') NOT NULL DEFAULT ''belum_bayar'' AFTER total_harga',
  'SELECT 1'
);
PREPARE migration_statement FROM @migration_sql;
EXECUTE migration_statement;
DEALLOCATE PREPARE migration_statement;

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
