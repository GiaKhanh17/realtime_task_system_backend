import * as bcrypt from 'bcrypt';
import { createConnection } from 'typeorm';

async function seed() {
  try {
    console.log('🌱 Starting database seeding...');

    const connection = await createConnection();
    const userRepository = connection.getRepository('User');
    const workspaceRepository = connection.getRepository('Workspace');
    const workspaceMemberRepository = connection.getRepository('WorkspaceMember');

    // Check if already seeded
    const existingUser = await userRepository.findOne({ where: { email: 'admin@test.com' } });
    if (existingUser) {
      console.log('✅ Database already seeded');
      await connection.close();
      return;
    }

    // Create admin user
    const hashedPassword = await bcrypt.hash('admin123', 10);
    const adminUser = await userRepository.save({
      id: 'admin-001',
      email: 'admin@test.com',
      passwordHash: hashedPassword,
    });

    // Create test user
    const testUser = await userRepository.save({
      id: 'user-001',
      email: 'user@test.com',
      passwordHash: await bcrypt.hash('user123', 10),
    });

    // Create workspace
    const workspace = await workspaceRepository.save({
      id: 'workspace-001',
      name: 'Test Workspace',
      ownerId: adminUser.id,
    });

    // Add members
    await workspaceMemberRepository.save({
      id: 'member-001',
      workspaceId: workspace.id,
      userId: adminUser.id,
      role: 'admin',
    });

    await workspaceMemberRepository.save({
      id: 'member-002',
      workspaceId: workspace.id,
      userId: testUser.id,
      role: 'member',
    });

    console.log('✅ Database seeded successfully!');
    console.log('📧 Admin email: admin@test.com');
    console.log('🔑 Admin password: admin123');
    console.log('📧 User email: user@test.com');
    console.log('🔑 User password: user123');

    await connection.close();
  } catch (error) {
    console.error('❌ Seeding failed:', error);
    process.exit(1);
  }
}

seed();