USE web_hotel;

SET @migration_sql = IF(
  (SELECT COUNT(*) FROM information_schema.columns
   WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'email') = 0,
  'ALTER TABLE users ADD COLUMN email VARCHAR(254) NULL AFTER username',
  'SELECT 1'
);
PREPARE migration_statement FROM @migration_sql;
EXECUTE migration_statement;
DEALLOCATE PREPARE migration_statement;

SET @migration_sql = IF(
  (SELECT COUNT(*) FROM information_schema.columns
   WHERE table_schema = DATABASE() AND table_name = 'users' AND column_name = 'status') = 0,
  'ALTER TABLE users ADD COLUMN status ENUM(''menunggu'', ''aktif'', ''ditolak'', ''nonaktif'') NOT NULL DEFAULT ''aktif'' AFTER role',
  'SELECT 1'
);
PREPARE migration_statement FROM @migration_sql;
EXECUTE migration_statement;
DEALLOCATE PREPARE migration_statement;

SET @migration_sql = IF(
  (SELECT COUNT(*) FROM information_schema.statistics
   WHERE table_schema = DATABASE() AND table_name = 'users'
     AND column_name = 'email' AND non_unique = 0) = 0,
  'ALTER TABLE users ADD UNIQUE KEY uq_users_email (email)',
  'SELECT 1'
);
PREPARE migration_statement FROM @migration_sql;
EXECUTE migration_statement;
DEALLOCATE PREPARE migration_statement;

UPDATE users SET status = 'nonaktif' WHERE is_active = 0 AND status = 'aktif';

CREATE TABLE IF NOT EXISTS registration_rate_limits (
  ip_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  window_started_at DATETIME NOT NULL,
  attempt_count TINYINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (ip_hash)
) ENGINE=InnoDB;
