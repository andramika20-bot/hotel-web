USE web_hotel;

ALTER TABLE users
  MODIFY COLUMN password VARCHAR(255) NOT NULL,
  ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1,
  ADD COLUMN session_version INT UNSIGNED NOT NULL DEFAULT 0;

ALTER TABLE booking
  ADD COLUMN checked_in_at DATETIME NULL,
  ADD COLUMN discount_amount INT NOT NULL DEFAULT 0;

CREATE TABLE activity_logs (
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
