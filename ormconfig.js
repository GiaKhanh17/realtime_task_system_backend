"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppDataSource = void 0;
var typeorm_1 = require("typeorm");
var user_entity_1 = require("./src/common/users/entities/user.entity");
var task_entity_1 = require("./src/task/entities/task.entity");
var workspace_member_entity_1 = require("./src/workspace/entities/workspace-member.entity");
var workspace_entity_1 = require("./src/workspace/entities/workspace.entity");
exports.AppDataSource = new typeorm_1.DataSource({
    type: 'mysql',
    host: process.env.DATABASE_HOST || 'localhost',
    port: parseInt(process.env.DATABASE_PORT, 10) || 3306,
    username: process.env.DATABASE_USER || 'root',
    password: process.env.DATABASE_PASSWORD || '123123',
    database: process.env.DATABASE_NAME || 'task_system',
    entities: [user_entity_1.User, workspace_entity_1.Workspace, workspace_member_entity_1.WorkspaceMember, task_entity_1.Task],
    migrations: [__dirname + '/src/migrations/*{.ts,.js}'],
    subscribers: [__dirname + '/src/subscriber/*{.ts,.js}'],
    synchronize: process.env.NODE_ENV !== 'production',
    logging: process.env.NODE_ENV === 'development',
    charset: 'utf8mb4_unicode_ci',
    timezone: '+07:00',
});
