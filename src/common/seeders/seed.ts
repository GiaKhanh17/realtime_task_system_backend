import * as bcrypt from 'bcrypt';
import { AppDataSource } from '../../../ormconfig';

async function seed() {
  try {
    console.log('🌱 Starting database seeding...');

    // Initialize data source
    await AppDataSource.initialize();
    console.log('✅ DataSource initialized');

    const userRepository = AppDataSource.getRepository('User');
    const workspaceRepository = AppDataSource.getRepository('Workspace');
    const workspaceMemberRepository = AppDataSource.getRepository('WorkspaceMember');

    // Check if already seeded
    const existingUser = await userRepository.findOne({ where: { email: 'admin@test.com' } });
    if (existingUser) {
      console.log('✅ Database already seeded');
      await AppDataSource.destroy();
      return;
    }

    console.log('🌱 Creating admin user...');
    // Create admin user
    const hashedPassword = await bcrypt.hash('admin123', 10);
    const adminUser = await userRepository.save({
      id: 'admin-001',
      email: 'admin@test.com',
      passwordHash: hashedPassword,
    });

    console.log('🌱 Creating test user...');
    // Create test user
    const testUser = await userRepository.save({
      id: 'user-001',
      email: 'user@test.com',
      passwordHash: await bcrypt.hash('user123', 10),
    });

    console.log('🌱 Creating workspace...');
    // Create workspace
    const workspace = await workspaceRepository.save({
      id: 'workspace-001',
      name: 'Test Workspace',
      ownerId: adminUser.id,
    });

    console.log('🌱 Adding workspace members...');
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

    await AppDataSource.destroy();
    console.log('✅ DataSource destroyed');
  } catch (error) {
    console.error('❌ Seeding failed:', error);
    process.exit(1);
  }
}

seed();