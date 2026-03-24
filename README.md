# Realtime Task System - Backend

A NestJS-based real-time task management API with WebSocket support, JWT authentication, and real-time collaboration features using TypeORM for database management.

## 📋 Hướng dẫn Cài đặt và Chạy Local

### Yêu cầu Hệ thống
- **Node.js**: v18+ (khuyến nghị v20+)
- **npm**: v9+
- **PostgreSQL**: v12+ (hoặc SQLite cho development đơn giản)
- **TypeORM**: ORM framework (phụ thuộc trong project)

### Bước Cài đặt

1. **Clone hoặc vào thư mục project**
   ```bash
   cd realtime_task_system_backend
   ```

2. **Cài đặt dependencies**
   ```bash
   npm install
   ```

3. **Cấu hình Database**
   
   **Option A: PostgreSQL (Recommended)**
   ```bash
   # Tạo PostgreSQL database
   createdb realtime_task_db
   ```
   
   **Option B: SQLite (Development)**
   - Mặc định chạy với SQLite (file `.db` trong project)
   - Không cần config thêm

4. **Cấu hình Environment Variables**
   
   Tạo file `.env` (hoặc `.env.local`):
   ```env
   # Database
   DB_TYPE=sqlite              # hoặc "postgres"
   DB_HOST=localhost
   DB_PORT=5432
   DB_USERNAME=postgres
   DB_PASSWORD=password
   DB_NAME=realtime_task_db
   
   # JWT
   JWT_SECRET=your_secret_key_here_min_32_chars
   JWT_EXPIRE_IN=7d            # Access token expiry
   JWT_REFRESH_EXPIRE_IN=30d   # Refresh token expiry
   
   # Server
   PORT=3001
   NODE_ENV=development
   ```

5. **Khởi tạo Database (Migrations)**
   ```bash
   # Run migrations
   npm run typeorm migration:run
   
   # Hoặc auto-sync (dev only)
   npm run typeorm schema:sync
   ```

6. **Chạy Development Server**
   ```bash
   npm run start:dev
   ```
   - Server chạy trên: `http://localhost:3001`
   - Auto-reload khi chỉnh sửa file
   - WebSocket lắng nghe trên cùng port

7. **Build cho Production**
   ```bash
   npm run build
   ```
   - Output: `dist/` folder

8. **Chạy Production Build**
   ```bash
   npm run start:prod
   ```

---

## 🏗️ Giải thích Quyết định Kỹ thuật

### 1. **Framework - NestJS**
```typescript
// Toàn bộ backend dùng NestJS
```

**Quyết định**: Chọn NestJS (thay vì Express, Fastify)

**Lý do**:
- **TypeScript first**: Full type safety, tránh runtime errors
- **Modular architecture**: Module system (auth.module, task.module, v.v.)
- **Decorators & Metadata**: Dễ config routes, guards, interceptors
- **Built-in features**: 
  - Pipes (validation)
  - Guards (authorization)
  - Interceptors (logging, response transformation)
  - Exception filters (centralized error handling)
- **WebSocket support**: Socket.IO integration built-in

**Structure**:
```
src/
  ├── auth/           # Authentication module
  ├── task/           # Task management module
  ├── workspace/      # Workspace module
  ├── common/         # Shared utilities (guards, filters, pipes)
  ├── config/         # Configuration
  ├── migrations/     # Database migrations
  └── main.ts         # App initialization
```

---

### 2. **Database - TypeORM + SQLite (dev) / PostgreSQL (prod)**
```typescript
// File: data-source.ts (TypeORM configuration)
```

**Quyết định**: TypeORM + SQLite for dev, PostgreSQL for production

**Lý do TypeORM**:
- Deep integration with NestJS
- Decorator-based entity definitions
- Query builder (type-safe SQL)
- Migrations support
- Relations (One-to-Many, Many-to-Many)

**Lý do SQLite for dev**:
- Zero configuration
- No external service needed
- File-based (easy to reset/backup)
- Fast for local testing

**Lý do PostgreSQL for prod**:
- Horizontal scaling
- Advanced features (JSONB, full-text search)
- Production-ready

**Entity Relationships**:
```
Workspace (1 entity)
  ↓ One-to-Many
  ├─→ Task (many)
  ├─→ WorkspaceMember (many)
  └─→ WorkspaceInvitation (many)

User (1 entity)
  ↓ One-to-Many
  ├─→ Task (created by)
  └─→ WorkspaceMember (membership in workspaces)
```

---

### 3. **Authentication - JWT (Access + Refresh Tokens)**
```typescript
// File: src/auth/strategies/jwt.strategy.ts
```

**Quyết định**: Dual-token system (Access + Refresh tokens)

**Flow**:
```
Client: POST /auth/login
  ↓
Backend:
  - Verify password
  - Generate accessToken (7 days)
  - Generate refreshToken (30 days)
  - Return both
  ↓
Client:
  - Store both tokens
  - Add accessToken to request headers
  - When accessToken expires: POST /auth/refresh with refreshToken
  ↓
Backend:
  - Verify refreshToken
  - Generate new accessToken
  - Return new accessToken
```

**Why not single token**?
- Short-lived access token = more secure (if leaked, less damage)
- Long-lived refresh token = better UX (less logins)
- If refresh token stolen: user can revoke all sessions

**Token Storage**:
- Frontend: localStorage (JWT accessible via JS)
- NOT recommended for production (vulnerable to XSS)
- Should use: httpOnly cookies in production

---

### 4. **WebSocket - Socket.IO Gateway + Socket Registry**
```typescript
// File: src/task/task.gateway.ts (WebSocket handlers)
// File: src/common/socket-registry.ts (User tracking)
```

**Quyết định**: Socket.IO Gateway + Socket Registry pattern

**Architecture**:
```
Client connects:
  - @WebSocketGateway() decorator on gateway class
  - @WebSocketServer() injects Server instance
  - @SubscribeMessage('event') decorators handle events

User tracking:
  - SocketRegistry maps email → Set<socketId>
  - When user connects: registerUserEmail(email, socketId)
  - When user disconnects: unregisterUserEmail(email, socketId)
  - Query: getSocketIdsForUser(email) → [socketId1, socketId2, ...]
```

**Event Flow**:
```
Client emits: create_task
  ↓
@SubscribeMessage('create_task') handler:
  - Validate + save to DB
  - Emit workspace notification → server.in(workspaceId)
  - For each tagged user:
      - Get socket IDs via registry
      - Emit personal notification to each socket
  ↓
All connected clients in workspace receive task_created
Users tagged receive personal_notification
```

**Why Socket Registry**?
- User can have multiple connections (multiple devices/tabs)
- Need to send personal notifications to ALL user's sockets
- Email is the key (unique identifier)

---

### 5. **Modules & Dependency Injection - NestJS Architecture**
```typescript
// File: src/app.module.ts (root module)
```

**Module Structure**:
```
AppModule (root)
  ├─ AuthModule
  │   ├─ AuthService (login, register, token operations)
  │   ├─ AuthController (POST /auth/login, /auth/register)
  │   └─ JwtStrategy (validate JWT tokens)
  │
  ├─ TaskModule
  │   ├─ TaskService (CRUD operations, validation)
  │   ├─ TaskController (REST endpoints)
  │   ├─ TaskGateway (WebSocket handlers)
  │   └─ Task Entity
  │
  ├─ WorkspaceModule
  │   ├─ WorkspaceService (workspace management)
  │   ├─ WorkspaceController (REST endpoints)
  │   ├─ Workspace, WorkspaceMember, WorkspaceInvitation Entities
  │   └─ Invite, WorkspaceAccess Guards
  │
  ├─ UsersModule
  │   ├─ UsersService (user queries)
  │   └─ User Entity
  │
  └─ CommonModule
      ├─ SocketRegistry (service for tracking online users)
      ├─ WorkspaceAccessGuard (verify user access to workspace)
      ├─ JwtAuthGuard (verify JWT token)
      ├─ HttpExceptionFilter (global error handling)
      ├─ WsExceptionFilter (WebSocket error handling)
      └─ ValidationPipe (DTO validation)
```

**Benefits**:
- Clear separation of concerns
- Dependency injection (modules auto-inject services)
- Reusable services across modules
- Easy testing (mock dependencies)

---

### 6. **Validation - DTOs + Pipes**
```typescript
// File: src/auth/dto/register.dto.ts
```

**Quyết định**: DTOs (data transfer objects) + class-validator

**DTO Example**:
```typescript
export class CreateTaskDTO {
  @IsString()
  @MinLength(3)
  title: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsDateString()
  @IsOptional()
  deadline?: string;

  @IsArray()
  @IsEmail({}, { each: true })
  @IsOptional()
  taggedUsers?: string[];
}

// In controller:
@Post('create')
async createTask(
  @Body(ValidationPipe) dto: CreateTaskDTO
) {
  // DTO automatically validated before reaching handler
  // If invalid: 400 Bad Request with error messages
}
```

**Validation Layers**:
1. **DTO validation** (type checking)
2. **Business logic validation** in service (e.g., user must be workspace member)
3. **Database constraints** (unique, foreign keys)

---

### 7. **Guards - Authorization & Authentication**
```typescript
// File: src/auth/guards/jwt-auth.guard.ts
// File: src/common/guards/workspace-access.guard.ts
```

**Guard Types**:

| Guard | Purpose | Usage |
|-------|---------|-------|
| `JwtAuthGuard` | Verify JWT token exists + valid | Protected endpoints |
| `LocalAuthGuard` | Verify password (used in login) | POST /auth/login |
| `WorkspaceAccessGuard` | Verify user member of workspace | /tasks/:id endpoints |

**Example**:
```typescript
@Post('tasks')
@UseGuards(JwtAuthGuard, WorkspaceAccessGuard)
async createTask(
  @Req() req: Request,  // User from JWT
  @Body() dto: CreateTaskDTO
) {
  // Only reached if:
  // 1. JWT valid
  // 2. User is member of workspace
}
```

---

### 8. **Response Format - Consistent Structure**
```typescript
// File: src/common/interceptors/response.interceptor.ts
```

**Response Pattern**:
```json
{
  "statusCode": 200,
  "message": "Success",
  "data": {
    "id": "...",
    "title": "...",
    ...
  }
}
```

**Error Response**:
```json
{
  "statusCode": 400,
  "message": "Validation failed",
  "error": {
    "title": "Title is required",
    "email": "Invalid email format"
  }
}
```

**Why**?
- Consistent format across all endpoints
- Easy client-side parsing
- Include metadata (statusCode, message, error details)

---

### 9. **Error Handling - Global Exception Filter**
```typescript
// File: src/common/filters/http-exception.filter.ts
// File: src/common/filters/ws-exception.filter.ts
```

**Exception Handling**:
```typescript
// Service throws:
throw new BadRequestException('Email already registered');

// Filter catches + transforms:
{
  statusCode: 400,
  message: 'Email already registered',
  timestamp: '2026-03-24T...',
  path: '/auth/register'
}

// Client receives formatted error
```

**HTTP vs WebSocket Exceptions**:
- HTTP: Return JSON response
- WebSocket: Emit error event + disconnect

---

### 10. **Workspace Invitations - Email-Based System**
```typescript
// File: src/workspace/workspace.service.ts (inviteMember method)
```

**Flow**:
```
Admin: /workspace/:id/invite (email: "user@example.com")
  ↓
Backend:
  - Create WorkspaceInvitation record
  - Store in DB (status: pending)
  ↓
Invited user:
  - Sees 📬 badge in UI
  - Can: Accept (join workspace) or Reject
  ↓
If Accept:
  - Create WorkspaceMember record
  - Delete invitation
  - User now in workspace
  ↓
If Reject:
  - Move to rejections history
  - Invitation soft-deleted
```

**Why Not Send Email**?
- Email sending needs SMTP setup
- Out of scope for this project
- UI shows invitations (users can check their account)
- Could add Postmark/SendGrid integration later

---

### 11. **Task Versioning - Optimistic Locking**
```typescript
// Entity has: version: number
```

**Issue**: Race condition
```
User 1: Update task description (version: 1)
User 2: Update task status (version: 1)
  ↓
If no version checking:
  - Server processes both
  - One overwrites the other (data loss!)
```

**Solution**: Version check
```typescript
// User sends: { version: 1, ... }
// Server checks: DB version === 1?
// Yes → update + increment version
// No → Conflict error (task was updated elsewhere)
```

**Expected behavior**:
```typescript
// User 1 (v1 → v2): description change
// User 2 (v1): status change
//   ↓
// Error: "Task version mismatch. Current version: 2"
// User 2 refetch + retry with new data
```

---

### 12. **Task Position/Ordering - Position Field**
```typescript
// Entity has: position: number
```

**Why not rely on createdAt**?
- Users can reorder tasks (drag-drop in UI)
- Position field stores explicit order
- When task moves: update position + reorder others

**Algorithm** (simplified):
```
Move task from position 0 to position 2:
  - Task 1 (pos 0) → pos 1
  - Task 2 (pos 1) → pos 2
  - Task 3 (pos 2) → pos 3
  ↓ Now in correct order
```

---

## 🚀 Những Điểm Sẽ Cải thiện Nếu Có Thêm Thời gian

### 1. **Email Notifications - Postmark/SendGrid Integration**
**Status**: High priority (users expect email)

**Setup**:
```typescript
// src/email/email.service.ts
import { Client } from 'postmark';

async sendInvitationEmail(email: string, invitationLink: string) {
  return this.postmarkClient.sendEmail({
    From: 'noreply@taskapp.com',
    To: email,
    Subject: 'Join our workspace',
    HtmlBody: `<a href="${invitationLink}">Accept invitation</a>`
  });
}

// Call in workspaceService.inviteMember()
```

**Choice**: Postmark or SendGrid (reliable, good pricing)

---

### 2. **Database Transactions - Atomic Operations**
**Status**: High priority (currently no transaction support)

**Issue**: Multi-step operations not atomic
```
Create task + update workspace stats + emit WebSocket:
  - Step 1: Create task ✓
  - Step 2: Update stats ✓
  - Step 3: Emit (fails)
  ↓ Task created but WebSocket event not sent!
```

**Solution**: Transactions
```typescript
await this.taskRepository.manager.transaction(async (manager) => {
  // All-or-nothing
  await manager.save(task);
  await manager.update(Workspace, { id }, { taskCount: taskCount + 1 });
  // If any fails: rollback all
});
```

---

### 3. **Caching - Redis for Performance**
**Status**: Medium priority

**Use cases**:
```typescript
// Cache frequently accessed data
@Cacheable({ ttl: 300 }) // 5 minutes
async getWorkspaceTasks(workspaceId: string) {
  return this.taskRepository.find({ workspaceId });
}

// When task updated:
@CacheClear()
async updateTask(id: string, dto: UpdateTaskDTO) {
  // Automatically clear cache
}
```

**Expected**: 70% faster queries

---

### 4. **Rate Limiting & Throttling**
**Status**: Medium priority (prevent abuse)

**Setup**:
```typescript
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';

// Allow 100 requests per 15 minutes per IP
@Module({
  imports: [
    ThrottlerModule.forRoot({
      ttl: 900, // 15 minutes
      limit: 100,
    }),
  ],
})
```

**Apply globally**:
```typescript
// main.ts
app.useGlobalGuards(new ThrottlerGuard());
```

---

### 5. **Logging & Monitoring - Winston + Sentry**
**Status**: High priority (production essentials)

**Setup**:
```typescript
// src/common/logger.service.ts
import * as winston from 'winston';

export class LoggerService {
  logger = winston.createLogger({
    transports: [
      new winston.transports.Console(),
      new winston.transports.File({ filename: 'error.log', level: 'error' }),
      new winston.transports.File({ filename: 'combined.log' }),
    ],
  });
}

// Use in services:
this.logger.info('Task created', { taskId, userId });
this.logger.error('Database error', { error });
```

**Sentry for production errors**:
```typescript
import * as Sentry from '@sentry/node';

Sentry.init({ dsn: process.env.SENTRY_DSN });
// Errors auto-captured
```

---

### 6. **Pagination - Limit + Offset**
**Status**: Medium priority

**Current**: Return all tasks (can be 10000+ items)

**Should**:
```typescript
// GET /tasks?limit=20&offset=0
async getTasks(
  @Query('limit') limit = 20,
  @Query('offset') offset = 0
) {
  const [tasks, total] = await this.taskRepository.findAndCount({
    take: limit,
    skip: offset,
  });
  return { tasks, total, hasMore: offset + limit < total };
}
```

---

### 7. **Search & Filters - Full-Text Search**
**Status**: Medium priority

**Current**: Basic text search in memory

**Should use PostgreSQL**: Full-text search
```sql
SELECT * FROM task 
WHERE tsv @@ plainto_tsquery('english', 'search term')
```

**Or Elasticsearch**: For complex queries

---

### 8. **Testing - Unit + Integration + E2E**
**Status**: High priority (currently 0% coverage)

**Setup**:
```bash
npm install --save-dev @nestjs/testing jest
```

**Test Example**:
```typescript
// src/task/task.service.spec.ts
describe('TaskService', () => {
  let service: TaskService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [TaskService],
    }).compile();
    service = module.get(TaskService);
  });

  it('should create task', async () => {
    const result = await service.createTask(dto);
    expect(result.title).toBe(dto.title);
  });
});
```

**Coverage target**: 70%+

---

### 9. **WebSocket Scalability - Redis Adapter**
**Status**: High priority (for multiple server instances)

**Issue**: WebSocket state only in-memory
```
Server 1: User A connected
Server 2: Broadcast "task created"
  ↓ User A (connected to Server 1) doesn't receive!
```

**Solution**: Redis Adapter
```typescript
import { createAdapter } from '@socket.io/redis-adapter';
import redis from 'socket.io-redis';

io.adapter(
  createAdapter(redisClient, redisClientSub)
);
// Now all servers sync WebSocket events via Redis
```

---

### 10. **Validation Rules - More Strict DTOs**
**Status**: Low priority

**Current**: Basic validation

**Should add**:
```typescript
// CreateTaskDTO
@IsString()
@MinLength(3)
@MaxLength(200)
@Matches(/^[a-zA-Z0-9 ,:!?-]+$/) // No special chars?
title: string;

@MinLength(0)
@MaxLength(2000)
description: string;

@MaxArraySize(10) // Max 10 tagged users
@IsEmail({}, { each: true })
taggedUsers: string[];
```

---

### 11. **API Documentation - Swagger/OpenAPI**
**Status**: Medium priority

**Setup**:
```typescript
// main.ts
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';

const config = new DocumentBuilder()
  .setTitle('Task API')
  .setDescription('Real-time task management API')
  .setVersion('1.0')
  .addBearerAuth()
  .build();

const document = SwaggerModule.createDocument(app, config);
SwaggerModule.setup('api', app, document);
```

**Result**: Interactive API docs at `http://localhost:3001/api`

---

### 12. **Seed Data - Factory Pattern**
**Status**: Low priority

**For testing/demo**:
```typescript
// src/seeds/seed.ts
async seedWorkspaces() {
  for (let i = 0; i < 5; i++) {
    await this.workspaceService.create({
      name: `Workspace ${i}`,
      createdBy: adminUser,
    });
  }
}

// Run: npm run seed:dev
```

---

## 📁 File Structure

```
src/
├── auth/                       # Authentication module
│   ├── auth.controller.ts      # POST /auth/login, /auth/register, /auth/refresh
│   ├── auth.service.ts         # Login, register, token generation logic
│   ├── auth.module.ts          # Module definition
│   ├── dto/
│   │   ├── login.dto.ts
│   │   ├── register.dto.ts
│   │   └── refresh-token.dto.ts
│   ├── guards/
│   │   ├── jwt-auth.guard.ts   # Verify JWT token
│   │   └── local-auth.guard.ts # Verify user/password
│   └── strategies/
│       └── jwt.strategy.ts     # JWT token validation strategy
│
├── task/                       # Task management module
│   ├── task.controller.ts      # REST endpoints (CRUD)
│   ├── task.service.ts         # Business logic
│   ├── task.gateway.ts         # WebSocket handlers (@SubscribeMessage)
│   ├── task.module.ts          # Module definition
│   ├── dto/
│   │   ├── create-task.dto.ts
│   │   └── update-task.dto.ts
│   └── entities/
│       └── task.entity.ts      # Task database entity
│
├── workspace/                  # Workspace management module
│   ├── workspace.controller.ts
│   ├── workspace.service.ts
│   ├── workspace.module.ts
│   ├── dto/
│   │   ├── create-workspace.dto.ts
│   │   └── invite-member.dto.ts
│   └── entities/
│       ├── workspace.entity.ts
│       ├── workspace-member.entity.ts
│       └── workspace-invitation.entity.ts
│
├── common/                     # Shared utilities
│   ├── socket-registry.ts      # Track online users (email → socketIds)
│   ├── socket.module.ts        # Socket registry provider
│   ├── filters/
│   │   ├── http-exception.filter.ts     # Global HTTP error handler
│   │   └── ws-exception.filter.ts       # WebSocket error handler
│   ├── guards/
│   │   ├── workspace-access.guard.ts    # Verify workspace membership
│   │   └── jwt-auth.guard.ts            # (duplicate of auth guard)
│   ├── interceptors/
│   │   ├── logging.interceptor.ts       # Log requests
│   │   └── response.interceptor.ts      # Standardize response format
│   └── pipes/
│       └── validation.pipe.ts           # DTO validation
│
├── config/
│   └── database.config.ts      # TypeORM configuration
│
├── migrations/
│   └── [timestamp]-*.ts        # Database migrations
│
├── app.module.ts               # Root module (imports all modules)
├── app.controller.ts           # Root controller (health check, etc)
├── app.service.ts              # Root service
└── main.ts                     # Entry point (bootstrap app)
```

---

## 🔌 Environment Variables

Create `.env` or use defaults:
```env
# Database
DB_TYPE=sqlite
DB_SYNCHRONIZE=true           # Auto-sync entities (dev only!)
DB_LOGGING=false              # Log SQL queries

# JWT
JWT_SECRET=your_jwt_secret_key_min_32_characters
JWT_EXPIRE_IN=7d
JWT_REFRESH_EXPIRE_IN=30d

# Server
PORT=3001
NODE_ENV=development
```

---

## 📦 Dependencies Overview

**Core**:
- `@nestjs/core`: NestJS framework
- `@nestjs/common`: Common utilities
- `@nestjs/websockets`: WebSocket support
- `@nestjs/jwt`: JWT auth strategy
- `@nestjs/passport`: Authentication strategies
- `passport-jwt`: JWT passport strategy

**Database**:
- `typeorm`: ORM framework
- `sqlite3` or `pg`: Database drivers

**Validation**:
- `class-validator`: DTO validation
- `class-transformer`: Class transformation

**Utilities**:
- `socket.io`: WebSocket library
- `bcrypt`: Password hashing

---

## 💡 Common Development Tasks

### Create a new endpoint
1. Add method in `.controller.ts`
2. Implement logic in `.service.ts`
3. Define DTO in `dto/` folder
4. Add guards if protected

### Add WebSocket event
1. Add `@SubscribeMessage('event_name')` in `.gateway.ts`
2. Implement handler logic
3. Emit response: `server.emit('response_event')`

### Run migrations
```bash
# Create new migration
npm run typeorm migration:generate -- src/migrations/MyMigration

# Run pending migrations
npm run typeorm migration:run

# Revert last migration
npm run typeorm migration:revert
```

### Debug database
```bash
# View SQLite DB
npm install --save-dev sqlite3
sqlite3 database.sqlite

# View PostgreSQL
psql -U postgres -d realtime_task_db
```

---

## 🔍 Architectural Diagrams

### Request Flow
```
Client HTTP Request
    ↓
NestJS Middleware
    ↓
Guard (Authentication/Authorization)
    ↓
Controller (Parse request)
    ↓
Service (Business logic)
    ↓
Repository (Database interaction)
    ↓
Response Interceptor (Format response)
    ↓
Client receives response
```

### WebSocket Flow
```
Client emits: create_task
    ↓
TaskGateway @SubscribeMessage('create_task')
    ↓
TaskService.create() (save to DB)
    ↓
Emit broadcasts:
    - server.in(workspaceId).emit('task_created')
    - For each tagged user:
        socketIds = socketRegistry.getSocketIdsForUser(email)
        server.to(socketIds).emit('personal_notification')
    ↓
Connected clients receive events
    ↓
Redux store update → UI re-render
```

---

## 🧪 Testing

**Unit test example**:
```typescript
describe('AuthService', () => {
  let service: AuthService;
  let repository: Repository<User>;

  beforeEach(async () => {
    const mockRepository = {
      findOne: jest.fn(),
      save: jest.fn(),
    };

    const module = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: getRepositoryToken(User), useValue: mockRepository },
      ],
    }).compile();

    service = module.get(AuthService);
    repository = module.get(getRepositoryToken(User));
  });

  it('should login user', async () => {
    const user = { email: 'test@example.com', password: hashed };
    jest.spyOn(repository, 'findOne').mockResolvedValue(user);

    const result = await service.login('test@example.com', 'password');
    expect(result.accessToken).toBeDefined();
  });
});
```

---

## ❓ Troubleshooting

**Q: "Cannot find module 'src/...'"**
- A: Ensure TypeScript paths configured in `tsconfig.json`
- Or: Use relative paths `../modules/...`

**Q: "Database connection refused"**
- A: Check DATABASE_URL environment variable
- Verify PostgreSQL running: `pg_isready -h localhost`
- For SQLite: Ensure `database.sqlite` file writable

**Q: "JWT token invalid"**
- A: Verify JWT_SECRET same across requests
- Token expired? Use /auth/refresh to get new token

**Q: "WebSocket not connecting"**
- A: Frontend and backend same port (3001)?
- Check CORS: ensur frontend origin allowed
- Browser DevTools → Network → WS tab

---

## 🔐 Security Considerations

- ✅ **Password hashing**: bcrypt (not plaintext)
- ✅ **JWT secret**: Use strong secret (32+ chars)
- ⚠️ **CORS**: Allow only frontend origin
- ⚠️ **Rate limiting**: Consider adding
- ⚠️ **Input validation**: Use DTOs + pipes
- ⚠️ **SQL injection**: TypeORM prevents (query builder)
- ❌ **HTTPS**: Use in production
- ❌ **httpOnly cookies**: Use for JWT tokens (instead of localStorage)

---

## 📝 Notes

- All entities auto-synced to DB (no manual migrations in dev)
- WebSocket events are real-time (no polling)
- Workspace roles: admin, member (no row-level permissions yet)
- Task sharing: via workspace membership (not individual sharing)

---

Created: 2026-03-24
Last Updated: 2026-03-24
