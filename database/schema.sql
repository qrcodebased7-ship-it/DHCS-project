CREATE DATABASE IF NOT EXISTS brightsmile_clinic
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;
USE brightsmile_clinic;

CREATE TABLE users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(254) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('patient', 'admin') NOT NULL DEFAULT 'patient',
  phone VARCHAR(32),
  age TINYINT UNSIGNED,
  dental_history TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE dentists (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  specialty VARCHAR(120) NOT NULL,
  photo_url VARCHAR(2048),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE dentist_availability (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  dentist_id BIGINT UNSIGNED NOT NULL,
  weekday TINYINT UNSIGNED NOT NULL COMMENT '0=Sunday through 6=Saturday',
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  FOREIGN KEY (dentist_id) REFERENCES dentists(id) ON DELETE CASCADE,
  CHECK (weekday <= 6),
  CHECK (start_time < end_time),
  UNIQUE KEY uq_dentist_weekday_hours (dentist_id, weekday, start_time, end_time)
);

CREATE TABLE services (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  description TEXT,
  duration_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 30,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE time_slots (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  CHECK (start_time < end_time),
  UNIQUE KEY uq_slot_time (start_time, end_time)
);

CREATE TABLE clinic_days_off (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  day_off DATE NOT NULL UNIQUE,
  reason VARCHAR(255),
  created_by BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE TABLE appointments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  patient_id BIGINT UNSIGNED NOT NULL,
  dentist_id BIGINT UNSIGNED NOT NULL,
  service_id BIGINT UNSIGNED NOT NULL,
  appointment_date DATE NOT NULL,
  time_slot_id BIGINT UNSIGNED NOT NULL,
  status ENUM('Pending', 'Approved', 'Declined', 'Rescheduled', 'Completed', 'Cancelled')
    NOT NULL DEFAULT 'Pending',
  patient_notes TEXT,
  cancellation_reason TEXT,
  cancelled_by ENUM('patient', 'admin'),
  cancelled_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  active_booking TINYINT GENERATED ALWAYS AS (
    CASE WHEN status IN ('Cancelled', 'Declined') THEN NULL ELSE 1 END
  ) STORED,
  FOREIGN KEY (patient_id) REFERENCES users(id),
  FOREIGN KEY (dentist_id) REFERENCES dentists(id),
  FOREIGN KEY (service_id) REFERENCES services(id),
  FOREIGN KEY (time_slot_id) REFERENCES time_slots(id),
  CHECK (
    (status = 'Cancelled' AND cancellation_reason IS NOT NULL AND cancelled_by IS NOT NULL AND cancelled_at IS NOT NULL)
    OR status <> 'Cancelled'
  ),
  UNIQUE KEY uq_dentist_active_slot (dentist_id, appointment_date, time_slot_id, active_booking),
  KEY idx_appointment_patient_date (patient_id, appointment_date),
  KEY idx_appointment_status_date (status, appointment_date)
);

CREATE TABLE treatment_notes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  appointment_id BIGINT UNSIGNED NOT NULL,
  diagnosis TEXT,
  dentist_notes TEXT,
  created_by BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE TABLE announcements (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(180) NOT NULL,
  message TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  published_by BIGINT UNSIGNED NOT NULL,
  published_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (published_by) REFERENCES users(id)
);

CREATE TABLE notifications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  appointment_id BIGINT UNSIGNED,
  message TEXT NOT NULL,
  channel ENUM('in_app', 'email') NOT NULL DEFAULT 'in_app',
  scheduled_for TIMESTAMP NULL,
  sent_at TIMESTAMP NULL,
  read_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE SET NULL,
  KEY idx_notification_user_read (user_id, read_at)
);

CREATE TABLE cancellation_log (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  appointment_id BIGINT UNSIGNED NOT NULL,
  cancelled_by_user_id BIGINT UNSIGNED NOT NULL,
  cancelled_by_role ENUM('patient', 'admin') NOT NULL,
  reason TEXT NOT NULL,
  cancelled_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (appointment_id) REFERENCES appointments(id),
  FOREIGN KEY (cancelled_by_user_id) REFERENCES users(id),
  KEY idx_cancellation_date (cancelled_at)
);
