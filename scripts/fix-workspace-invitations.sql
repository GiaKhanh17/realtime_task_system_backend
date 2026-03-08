-- Fix lỗi FK incompatible: drop và tạo lại bảng workspace_invitations
-- Nguyên nhân: charset/collation khác workspaces, users hoặc TypeORM cố thêm FK
--
-- Chạy:
--   mysql -u root -p task_system < scripts/fix-workspace-invitations.sql
-- Hoặc mở MySQL Workbench, chọn DB task_system, chạy nội dung này.
--
-- Sau đó restart backend.

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS `workspace_invitations`;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE `workspace_invitations` (
  `id` VARCHAR(36) NOT NULL PRIMARY KEY,
  `workspace_id` VARCHAR(36) NOT NULL,
  `invitee_id` VARCHAR(36) NOT NULL,
  `inviter_id` VARCHAR(36) NOT NULL,
  `role` VARCHAR(50) NOT NULL DEFAULT 'member',
  `status` VARCHAR(20) NOT NULL DEFAULT 'pending',
  `created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  INDEX `idx_workspace_invitations_workspace_id` (`workspace_id`),
  INDEX `idx_workspace_invitations_invitee_id` (`invitee_id`),
  INDEX `idx_workspace_invitations_inviter_id` (`inviter_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
