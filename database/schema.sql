-- ============================================================================
-- SchoolOS Complete Multi-Tenant MySQL 8 Schema
-- Database: MySQL 8.0+ (InnoDB, utf8mb4_unicode_ci)
-- Auth: 100% MySQL-backed (users + sessions tables, NO Supabase)
-- Fees: 100% Manual / Offline Counter Collection (NO Razorpay, NO Gateway)
-- Money: Stored in integer paise (BIGINT) so ₹1.00 = 100 paise (zero rounding drift)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `schoolos`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `schoolos`;

SET FOREIGN_KEY_CHECKS = 0;

-- ----------------------------------------------------------------------------
-- 1. SAAS PLATFORM & SUBSCRIPTIONS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `subscription_plans` (
  `id` CHAR(36) NOT NULL,
  `code` VARCHAR(40) NOT NULL,
  `name` VARCHAR(80) NOT NULL,
  `monthly_price_paise` BIGINT NOT NULL DEFAULT 0,
  `annual_price_paise` BIGINT NOT NULL DEFAULT 0,
  `student_limit` INT NOT NULL DEFAULT 100,
  `storage_mb` INT NOT NULL DEFAULT 1024,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_plan_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `schools` (
  `id` CHAR(36) NOT NULL,
  `name` VARCHAR(160) NOT NULL,
  `slug` VARCHAR(120) NOT NULL,
  `board` VARCHAR(60) NULL DEFAULT 'CBSE',
  `affiliation_no` VARCHAR(80) NULL,
  `udise_code` VARCHAR(40) NULL,
  `phone` VARCHAR(32) NULL,
  `email` VARCHAR(160) NULL,
  `address` TEXT NULL,
  `city` VARCHAR(80) NULL,
  `state` VARCHAR(80) NOT NULL DEFAULT 'Bihar',
  `pincode` VARCHAR(12) NULL,
  `receipt_prefix` VARCHAR(20) NOT NULL DEFAULT 'RCP',
  `next_receipt_seq` INT NOT NULL DEFAULT 1,
  `currency` VARCHAR(8) NOT NULL DEFAULT 'INR',
  `enabled_modules` JSON NOT NULL,
  `status` ENUM('trial','active','past_due','suspended','cancelled') NOT NULL DEFAULT 'active',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_school_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `subscriptions` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `plan_id` CHAR(36) NOT NULL,
  `billing_cycle` ENUM('monthly','annual') NOT NULL DEFAULT 'annual',
  `status` ENUM('trial','active','past_due','suspended','cancelled') NOT NULL DEFAULT 'active',
  `start_date` DATE NOT NULL,
  `renewal_date` DATE NOT NULL,
  `student_limit` INT NOT NULL DEFAULT 500,
  `storage_mb` INT NOT NULL DEFAULT 5120,
  `notes` TEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_sub_school` (`school_id`),
  CONSTRAINT `fk_sub_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_sub_plan` FOREIGN KEY (`plan_id`) REFERENCES `subscription_plans`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. AUTHENTICATION, USERS, SESSIONS, ROLES & PERMISSIONS (100% MySQL)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id` CHAR(36) NOT NULL,
  `full_name` VARCHAR(140) NOT NULL,
  `email` VARCHAR(180) NOT NULL,
  `phone` VARCHAR(32) NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `is_super_admin` TINYINT(1) NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `last_login_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user_email` (`email`),
  KEY `idx_user_phone` (`phone`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sessions` (
  `id` CHAR(36) NOT NULL,
  `user_id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NULL,
  `token_hash` CHAR(64) NOT NULL,
  `user_agent` VARCHAR(255) NULL,
  `expires_at` DATETIME NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_session_token` (`token_hash`),
  KEY `idx_session_user` (`user_id`),
  KEY `idx_session_expiry` (`expires_at`),
  CONSTRAINT `fk_sess_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_sess_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `roles` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NULL,
  `code` VARCHAR(50) NOT NULL,
  `name` VARCHAR(80) NOT NULL,
  `description` VARCHAR(255) NULL,
  `is_system` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  KEY `idx_role_school` (`school_id`),
  UNIQUE KEY `uk_role_scope_code` (`school_id`, `code`),
  CONSTRAINT `fk_role_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `permissions` (
  `id` CHAR(36) NOT NULL,
  `code` VARCHAR(80) NOT NULL,
  `label` VARCHAR(120) NOT NULL,
  `module` VARCHAR(50) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_perm_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `role_permissions` (
  `role_id` CHAR(36) NOT NULL,
  `permission_id` CHAR(36) NOT NULL,
  PRIMARY KEY (`role_id`, `permission_id`),
  CONSTRAINT `fk_rp_role` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_rp_perm` FOREIGN KEY (`permission_id`) REFERENCES `permissions`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `school_memberships` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `user_id` CHAR(36) NOT NULL,
  `status` ENUM('active','inactive') NOT NULL DEFAULT 'active',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_member_school_user` (`school_id`, `user_id`),
  KEY `idx_member_user` (`user_id`),
  CONSTRAINT `fk_mem_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_mem_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `membership_roles` (
  `membership_id` CHAR(36) NOT NULL,
  `role_id` CHAR(36) NOT NULL,
  PRIMARY KEY (`membership_id`, `role_id`),
  CONSTRAINT `fk_mr_mem` FOREIGN KEY (`membership_id`) REFERENCES `school_memberships`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_mr_role` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NULL,
  `user_id` CHAR(36) NULL,
  `action` VARCHAR(100) NOT NULL,
  `entity_type` VARCHAR(60) NOT NULL,
  `entity_id` CHAR(36) NULL,
  `summary` VARCHAR(255) NOT NULL,
  `metadata` JSON NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_audit_school_date` (`school_id`, `created_at`),
  CONSTRAINT `fk_audit_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_audit_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. ACADEMICS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `academic_years` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `name` VARCHAR(40) NOT NULL,
  `start_date` DATE NOT NULL,
  `end_date` DATE NOT NULL,
  `is_current` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_ay_school_name` (`school_id`, `name`),
  CONSTRAINT `fk_ay_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `terms` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `academic_year_id` CHAR(36) NOT NULL,
  `name` VARCHAR(80) NOT NULL,
  `start_date` DATE NOT NULL,
  `end_date` DATE NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_terms_school` (`school_id`),
  CONSTRAINT `fk_terms_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_terms_ay` FOREIGN KEY (`academic_year_id`) REFERENCES `academic_years`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `staff` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `user_id` CHAR(36) NULL,
  `employee_code` VARCHAR(40) NULL,
  `full_name` VARCHAR(140) NOT NULL,
  `designation` VARCHAR(100) NOT NULL,
  `department` VARCHAR(80) NULL,
  `phone` VARCHAR(32) NULL,
  `email` VARCHAR(180) NULL,
  `joining_date` DATE NULL,
  `status` ENUM('active','on_leave','archived') NOT NULL DEFAULT 'active',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_staff_school` (`school_id`),
  CONSTRAINT `fk_staff_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_staff_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `classes` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `name` VARCHAR(60) NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_class_school_name` (`school_id`, `name`),
  CONSTRAINT `fk_class_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sections` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `class_id` CHAR(36) NOT NULL,
  `name` VARCHAR(30) NOT NULL,
  `room_no` VARCHAR(30) NULL,
  `class_teacher_staff_id` CHAR(36) NULL,
  `capacity` INT NOT NULL DEFAULT 45,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_section_class_name` (`class_id`, `name`),
  KEY `idx_section_school` (`school_id`),
  CONSTRAINT `fk_sec_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_sec_class` FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_sec_teacher` FOREIGN KEY (`class_teacher_staff_id`) REFERENCES `staff`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `subjects` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `name` VARCHAR(80) NOT NULL,
  `code` VARCHAR(24) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_subject_school_name` (`school_id`, `name`),
  CONSTRAINT `fk_subj_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `class_subjects` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `class_id` CHAR(36) NOT NULL,
  `subject_id` CHAR(36) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_class_subject` (`class_id`, `subject_id`),
  CONSTRAINT `fk_cs_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_cs_class` FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_cs_subject` FOREIGN KEY (`subject_id`) REFERENCES `subjects`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `teacher_assignments` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `academic_year_id` CHAR(36) NOT NULL,
  `section_id` CHAR(36) NOT NULL,
  `subject_id` CHAR(36) NOT NULL,
  `staff_id` CHAR(36) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_ta_sec_subj` (`academic_year_id`, `section_id`, `subject_id`),
  KEY `idx_ta_school` (`school_id`),
  CONSTRAINT `fk_ta_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ta_ay` FOREIGN KEY (`academic_year_id`) REFERENCES `academic_years`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ta_sec` FOREIGN KEY (`section_id`) REFERENCES `sections`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ta_subj` FOREIGN KEY (`subject_id`) REFERENCES `subjects`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ta_staff` FOREIGN KEY (`staff_id`) REFERENCES `staff`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `school_calendar_days` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `day_date` DATE NOT NULL,
  `day_type` ENUM('holiday','event','exam_day','working_override') NOT NULL DEFAULT 'holiday',
  `title` VARCHAR(140) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_cal_school_day` (`school_id`, `day_date`),
  CONSTRAINT `fk_cal_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. STUDENTS & GUARDIANS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `students` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `user_id` CHAR(36) NULL,
  `admission_no` VARCHAR(40) NOT NULL,
  `full_name` VARCHAR(140) NOT NULL,
  `dob` DATE NULL,
  `gender` VARCHAR(24) NULL,
  `blood_group` VARCHAR(10) NULL,
  `photo_url` VARCHAR(255) NULL,
  `address` TEXT NULL,
  `admission_date` DATE NOT NULL,
  `class_id` CHAR(36) NULL,
  `section_id` CHAR(36) NULL,
  `roll_no` INT NULL,
  `academic_year_id` CHAR(36) NULL,
  `pen_no` VARCHAR(40) NULL,
  `status` ENUM('active','transferred','archived') NOT NULL DEFAULT 'active',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_student_adm` (`school_id`, `admission_no`),
  KEY `idx_student_school_cls` (`school_id`, `class_id`, `section_id`),
  KEY `idx_student_name` (`school_id`, `full_name`),
  CONSTRAINT `fk_stu_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_stu_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_stu_class` FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_stu_section` FOREIGN KEY (`section_id`) REFERENCES `sections`(`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_stu_ay` FOREIGN KEY (`academic_year_id`) REFERENCES `academic_years`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `guardians` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `user_id` CHAR(36) NULL,
  `full_name` VARCHAR(140) NOT NULL,
  `phone` VARCHAR(32) NOT NULL,
  `email` VARCHAR(180) NULL,
  `address` TEXT NULL,
  `occupation` VARCHAR(80) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_guard_school_phone` (`school_id`, `phone`),
  CONSTRAINT `fk_guard_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_guard_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `student_guardians` (
  `student_id` CHAR(36) NOT NULL,
  `guardian_id` CHAR(36) NOT NULL,
  `relationship` VARCHAR(40) NOT NULL DEFAULT 'Parent',
  `is_primary` TINYINT(1) NOT NULL DEFAULT 1,
  `is_emergency` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`student_id`, `guardian_id`),
  CONSTRAINT `fk_sg_stu` FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_sg_guard` FOREIGN KEY (`guardian_id`) REFERENCES `guardians`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `enrolments` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `student_id` CHAR(36) NOT NULL,
  `academic_year_id` CHAR(36) NOT NULL,
  `class_id` CHAR(36) NOT NULL,
  `section_id` CHAR(36) NOT NULL,
  `roll_no` INT NULL,
  `status` ENUM('active','promoted','transferred','withdrawn') NOT NULL DEFAULT 'active',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_enrol_stu_ay` (`student_id`, `academic_year_id`),
  KEY `idx_enrol_school` (`school_id`),
  CONSTRAINT `fk_enr_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_enr_stu` FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_enr_ay` FOREIGN KEY (`academic_year_id`) REFERENCES `academic_years`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_enr_class` FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`),
  CONSTRAINT `fk_enr_sec` FOREIGN KEY (`section_id`) REFERENCES `sections`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `student_documents` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `student_id` CHAR(36) NOT NULL,
  `doc_type` VARCHAR(60) NOT NULL,
  `file_name` VARCHAR(180) NOT NULL,
  `file_path` VARCHAR(255) NOT NULL,
  `uploaded_by` CHAR(36) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_sdoc_stu` (`student_id`),
  CONSTRAINT `fk_sdoc_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_sdoc_stu` FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. ATTENDANCE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `attendance_sessions` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `section_id` CHAR(36) NOT NULL,
  `session_date` DATE NOT NULL,
  `submitted_by` CHAR(36) NULL,
  `submitted_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `notes` VARCHAR(255) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_att_sec_date` (`school_id`, `section_id`, `session_date`),
  CONSTRAINT `fk_atts_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_atts_sec` FOREIGN KEY (`section_id`) REFERENCES `sections`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_atts_user` FOREIGN KEY (`submitted_by`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `attendance_records` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `session_id` CHAR(36) NOT NULL,
  `student_id` CHAR(36) NOT NULL,
  `status` ENUM('present','absent','late','excused') NOT NULL DEFAULT 'present',
  `remark` VARCHAR(180) NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_att_rec_stu` (`session_id`, `student_id`),
  KEY `idx_attr_stu` (`school_id`, `student_id`),
  CONSTRAINT `fk_attr_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_attr_sess` FOREIGN KEY (`session_id`) REFERENCES `attendance_sessions`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_attr_stu` FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `attendance_change_logs` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `record_id` CHAR(36) NOT NULL,
  `old_status` VARCHAR(20) NOT NULL,
  `new_status` VARCHAR(20) NOT NULL,
  `reason` VARCHAR(255) NOT NULL,
  `changed_by` CHAR(36) NULL,
  `changed_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_attlog_rec` (`record_id`),
  CONSTRAINT `fk_attlog_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_attlog_rec` FOREIGN KEY (`record_id`) REFERENCES `attendance_records`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_attlog_user` FOREIGN KEY (`changed_by`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. FEE MANAGEMENT (OFFLINE COUNTER ONLY — NO RAZORPAY / NO GATEWAY)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `fee_heads` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `name` VARCHAR(80) NOT NULL,
  `description` VARCHAR(180) NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_fee_head_name` (`school_id`, `name`),
  CONSTRAINT `fk_fh_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `fee_structures` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `academic_year_id` CHAR(36) NOT NULL,
  `class_id` CHAR(36) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `frequency` ENUM('monthly','quarterly','half_yearly','annually','one_time') NOT NULL DEFAULT 'monthly',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_fs_school` (`school_id`),
  CONSTRAINT `fk_fs_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_fs_ay` FOREIGN KEY (`academic_year_id`) REFERENCES `academic_years`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_fs_class` FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `fee_structure_items` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `fee_structure_id` CHAR(36) NOT NULL,
  `fee_head_id` CHAR(36) NOT NULL,
  `amount_paise` BIGINT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_fsi_head` (`fee_structure_id`, `fee_head_id`),
  CONSTRAINT `fk_fsi_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_fsi_fs` FOREIGN KEY (`fee_structure_id`) REFERENCES `fee_structures`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_fsi_fh` FOREIGN KEY (`fee_head_id`) REFERENCES `fee_heads`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `fee_invoices` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `student_id` CHAR(36) NOT NULL,
  `academic_year_id` CHAR(36) NULL,
  `invoice_no` VARCHAR(40) NOT NULL,
  `billing_label` VARCHAR(80) NOT NULL,
  `due_date` DATE NOT NULL,
  `subtotal_paise` BIGINT NOT NULL DEFAULT 0,
  `discount_paise` BIGINT NOT NULL DEFAULT 0,
  `late_fee_paise` BIGINT NOT NULL DEFAULT 0,
  `total_paise` BIGINT NOT NULL DEFAULT 0,
  `paid_paise` BIGINT NOT NULL DEFAULT 0,
  `status` ENUM('unpaid','partial','paid','waived') NOT NULL DEFAULT 'unpaid',
  `discount_reason` VARCHAR(180) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_inv_no` (`school_id`, `invoice_no`),
  KEY `idx_inv_student` (`school_id`, `student_id`),
  KEY `idx_inv_status` (`school_id`, `status`),
  CONSTRAINT `fk_inv_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_inv_student` FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_inv_ay` FOREIGN KEY (`academic_year_id`) REFERENCES `academic_years`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `fee_invoice_items` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `invoice_id` CHAR(36) NOT NULL,
  `fee_head_id` CHAR(36) NULL,
  `label` VARCHAR(100) NOT NULL,
  `amount_paise` BIGINT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_invi_inv` (`invoice_id`),
  CONSTRAINT `fk_invi_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_invi_inv` FOREIGN KEY (`invoice_id`) REFERENCES `fee_invoices`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_invi_fh` FOREIGN KEY (`fee_head_id`) REFERENCES `fee_heads`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Manual / offline counter payment receipts ONLY (no online gateway columns)
CREATE TABLE IF NOT EXISTS `payments` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `student_id` CHAR(36) NOT NULL,
  `receipt_no` VARCHAR(40) NOT NULL,
  `amount_paise` BIGINT NOT NULL,
  `paid_on` DATE NOT NULL,
  `reference_note` VARCHAR(180) NULL,
  `collected_by` CHAR(36) NULL,
  `status` ENUM('completed','reversed') NOT NULL DEFAULT 'completed',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_receipt_no` (`school_id`, `receipt_no`),
  KEY `idx_pay_school_date` (`school_id`, `paid_on`),
  KEY `idx_pay_student` (`student_id`),
  CONSTRAINT `fk_pay_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_pay_student` FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_pay_user` FOREIGN KEY (`collected_by`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `payment_allocations` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `payment_id` CHAR(36) NOT NULL,
  `invoice_id` CHAR(36) NOT NULL,
  `amount_paise` BIGINT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_pa_pay` (`payment_id`),
  KEY `idx_pa_inv` (`invoice_id`),
  CONSTRAINT `fk_pa_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_pa_pay` FOREIGN KEY (`payment_id`) REFERENCES `payments`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_pa_inv` FOREIGN KEY (`invoice_id`) REFERENCES `fee_invoices`(`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `refunds` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `payment_id` CHAR(36) NOT NULL,
  `amount_paise` BIGINT NOT NULL,
  `reason` VARCHAR(255) NOT NULL,
  `processed_by` CHAR(36) NULL,
  `processed_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_ref_pay` (`payment_id`),
  CONSTRAINT `fk_ref_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ref_pay` FOREIGN KEY (`payment_id`) REFERENCES `payments`(`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_ref_user` FOREIGN KEY (`processed_by`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 7. EXAMINATIONS & REPORT CARDS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `grading_schemes` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `name` VARCHAR(80) NOT NULL,
  `bands_json` JSON NOT NULL,
  `is_default` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  KEY `idx_gs_school` (`school_id`),
  CONSTRAINT `fk_gs_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `exams` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `academic_year_id` CHAR(36) NOT NULL,
  `class_id` CHAR(36) NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `exam_type` ENUM('unit_test','monthly_test','half_yearly','annual','practical') NOT NULL DEFAULT 'unit_test',
  `start_date` DATE NULL,
  `end_date` DATE NULL,
  `status` ENUM('draft','approved','published') NOT NULL DEFAULT 'draft',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_exam_school` (`school_id`),
  CONSTRAINT `fk_ex_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ex_ay` FOREIGN KEY (`academic_year_id`) REFERENCES `academic_years`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ex_class` FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `exam_subjects` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `exam_id` CHAR(36) NOT NULL,
  `subject_id` CHAR(36) NOT NULL,
  `max_marks` INT NOT NULL DEFAULT 100,
  `pass_marks` INT NOT NULL DEFAULT 33,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_ex_subj` (`exam_id`, `subject_id`),
  CONSTRAINT `fk_exs_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_exs_exam` FOREIGN KEY (`exam_id`) REFERENCES `exams`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_exs_subj` FOREIGN KEY (`subject_id`) REFERENCES `subjects`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `marks` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `exam_subject_id` CHAR(36) NOT NULL,
  `student_id` CHAR(36) NOT NULL,
  `marks_obtained` DECIMAL(6,2) NULL,
  `is_absent` TINYINT(1) NOT NULL DEFAULT 0,
  `teacher_remark` VARCHAR(180) NULL,
  `entered_by` CHAR(36) NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_marks_stu_subj` (`exam_subject_id`, `student_id`),
  KEY `idx_marks_stu` (`student_id`),
  CONSTRAINT `fk_mk_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_mk_exs` FOREIGN KEY (`exam_subject_id`) REFERENCES `exam_subjects`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_mk_stu` FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 8. TIMETABLE & HOMEWORK
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `timetable_periods` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `period_no` INT NOT NULL,
  `label` VARCHAR(40) NOT NULL,
  `start_time` VARCHAR(10) NOT NULL,
  `end_time` VARCHAR(10) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_tt_period` (`school_id`, `period_no`),
  CONSTRAINT `fk_ttp_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `timetable_entries` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `section_id` CHAR(36) NOT NULL,
  `day_of_week` TINYINT NOT NULL COMMENT '1=Mon .. 6=Sat',
  `period_id` CHAR(36) NOT NULL,
  `subject_id` CHAR(36) NOT NULL,
  `staff_id` CHAR(36) NULL,
  `room_no` VARCHAR(30) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_tt_slot` (`section_id`, `day_of_week`, `period_id`),
  KEY `idx_tt_teacher_slot` (`school_id`, `staff_id`, `day_of_week`, `period_id`),
  CONSTRAINT `fk_tte_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_tte_sec` FOREIGN KEY (`section_id`) REFERENCES `sections`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_tte_per` FOREIGN KEY (`period_id`) REFERENCES `timetable_periods`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_tte_subj` FOREIGN KEY (`subject_id`) REFERENCES `subjects`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_tte_staff` FOREIGN KEY (`staff_id`) REFERENCES `staff`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `homework` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `section_id` CHAR(36) NOT NULL,
  `subject_id` CHAR(36) NOT NULL,
  `title` VARCHAR(160) NOT NULL,
  `instructions` TEXT NOT NULL,
  `due_date` DATE NOT NULL,
  `attachment_name` VARCHAR(180) NULL,
  `attachment_path` VARCHAR(255) NULL,
  `created_by` CHAR(36) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_hw_sec_due` (`school_id`, `section_id`, `due_date`),
  CONSTRAINT `fk_hw_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_hw_sec` FOREIGN KEY (`section_id`) REFERENCES `sections`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_hw_subj` FOREIGN KEY (`subject_id`) REFERENCES `subjects`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_hw_user` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 9. NOTICES & IN-APP NOTIFICATIONS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `notices` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `title` VARCHAR(180) NOT NULL,
  `body` TEXT NOT NULL,
  `audience` ENUM('all','teachers','parents','students','class') NOT NULL DEFAULT 'all',
  `target_class_id` CHAR(36) NULL,
  `status` ENUM('draft','published') NOT NULL DEFAULT 'published',
  `published_by` CHAR(36) NULL,
  `published_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_notice_school` (`school_id`, `status`, `published_at`),
  CONSTRAINT `fk_nt_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_nt_class` FOREIGN KEY (`target_class_id`) REFERENCES `classes`(`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_nt_user` FOREIGN KEY (`published_by`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notifications` (
  `id` CHAR(36) NOT NULL,
  `school_id` CHAR(36) NOT NULL,
  `user_id` CHAR(36) NOT NULL,
  `title` VARCHAR(160) NOT NULL,
  `message` TEXT NOT NULL,
  `kind` ENUM('attendance','fee','exam','notice','homework','system') NOT NULL DEFAULT 'notice',
  `is_read` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_notif_user` (`user_id`, `is_read`, `created_at`),
  CONSTRAINT `fk_nf_school` FOREIGN KEY (`school_id`) REFERENCES `schools`(`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_nf_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
