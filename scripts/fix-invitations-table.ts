/**
 * Fix lỗi FK incompatible: drop và tạo lại bảng workspace_invitations
 * (cùng charset/collation với workspaces, users, không có FK)
 * Chạy: npx ts-node -r dotenv/config scripts/fix-invitations-table.ts
 */
import 'dotenv/config';
import * as mysql from 'mysql2/promise';

async function run() {
  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST || 'localhost',
    port: parseInt(process.env.DATABASE_PORT || '3306', 10),
    user: process.env.DATABASE_USER || 'root',
    password: process.env.DATABASE_PASSWORD || '123123',
    database: process.env.DATABASE_NAME || 'task_system',
  });

  try {
    await conn.execute('SET FOREIGN_KEY_CHECKS = 0');
    await conn.execute('DROP TABLE IF EXISTS `workspace_invitations`');
    await conn.execute(`CREATE TABLE workspace_invitations (
      id VARCHAR(36) NOT NULL PRIMARY KEY,
      workspace_id VARCHAR(36) NOT NULL,
      invitee_id VARCHAR(36) NOT NULL,
      inviter_id VARCHAR(36) NOT NULL,
      role VARCHAR(50) NOT NULL DEFAULT 'member',
      status VARCHAR(20) NOT NULL DEFAULT 'pending',
      created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
      updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
      INDEX idx_workspace_invitations_workspace_id (workspace_id),
      INDEX idx_workspace_invitations_invitee_id (invitee_id),
      INDEX idx_workspace_invitations_inviter_id (inviter_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    await conn.execute('SET FOREIGN_KEY_CHECKS = 1');
    console.log('✓ Fixed workspace_invitations table. Restart backend.');
  } finally {
    await conn.end();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
