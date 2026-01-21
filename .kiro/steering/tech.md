# Technology Stack & Conventions

## Tech Stack

### Backend
- **Framework**: NestJS 10+ (TypeScript)
- **Database**: MySQL 8.0+ / MariaDB 10.5+
- **ORM**: Prisma 5+
- **Authentication**: JWT with Passport
- **Validation**: class-validator, class-transformer
- **File Upload**: Multer + Cloudinary
- **API Docs**: Swagger/OpenAPI
- **Testing**: Jest

### Frontend (4 separate Next.js apps)
- **Framework**: Next.js 14+ with App Router
- **Language**: TypeScript
- **Styling**: TailwindCSS 4
- **State Management**: Zustand
- **Forms**: React Hook Form + Zod
- **HTTP Client**: Axios
- **UI Components**: shadcn/ui (Radix UI primitives)
- **Icons**: Lucide React
- **Notifications**: react-hot-toast

### Infrastructure
- **Containerization**: Docker + Docker Compose
- **Reverse Proxy**: Nginx
- **SSL**: Let's Encrypt certificates
- **Deployment**: VPS with Docker Compose

## Common Commands

### Development (Recommended)
```bash
# Start full dev environment with hot reload
./start-dev-env.sh

# With logs
./start-dev-env.sh --logs

# Full rebuild
./start-dev-env.sh --rebuild
```

### Backend
```bash
cd backend

# Development
npm run start:dev

# Build
npm run build

# Production
npm run start:prod

# Prisma
npm run prisma:generate      # Generate Prisma client
npm run prisma:migrate       # Run migrations (dev)
npm run prisma:migrate:deploy # Deploy migrations (prod)
npm run prisma:studio        # Open Prisma Studio
npm run prisma:seed          # Seed database

# Testing
npm run test                 # Unit tests
npm run test:e2e            # E2E tests
npm run test:cov            # Coverage
```

### Frontend
```bash
cd frontend-{client|admin|trader|landing}

# Development
npm run dev

# Build
npm run build

# Production
npm run start

# Lint
npm run lint
```

### Docker
```bash
# Development
docker-compose -f docker-compose.dev.yml up

# Production
docker-compose up -d

# View logs
docker-compose logs -f [service-name]

# Rebuild
docker-compose up -d --build
```

## Code Conventions

### Backend (NestJS)

**Module Structure**: Each feature has its own module with controller, service, DTOs
```typescript
feature/
├── feature.controller.ts
├── feature.service.ts
├── feature.module.ts
└── dto/
    ├── create-feature.dto.ts
    └── update-feature.dto.ts
```

**Service Pattern**: Business logic in services, controllers handle HTTP
```typescript
@Injectable()
export class FeatureService {
  constructor(private prisma: PrismaService) {}
  
  async findAll() {
    return this.prisma.feature.findMany();
  }
}
```

**DTOs**: Use class-validator decorators for validation
```typescript
export class CreateDto {
  @IsString()
  @IsNotEmpty()
  name: string;
  
  @IsEmail()
  email: string;
}
```

**Error Handling**: Use NestJS built-in exceptions
```typescript
throw new NotFoundException('Resource not found');
throw new BadRequestException('Invalid input');
throw new UnauthorizedException('Not authorized');
```

**Authentication**: Use guards for protected routes
```typescript
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'TRADER')
@Get()
async findAll() { }
```

### Frontend (Next.js)

**App Router Structure**: Use Next.js 14 App Router conventions
```
app/
├── layout.tsx           # Root layout
├── page.tsx            # Homepage
├── (auth)/             # Route group
│   ├── login/
│   └── register/
└── dashboard/
    └── [id]/           # Dynamic route
```

**API Client Pattern**: Centralized API client with interceptors
```typescript
// lib/api/client.ts
class ApiClient {
  private client: AxiosInstance;
  
  constructor() {
    this.client = axios.create({
      baseURL: API_URL,
    });
    
    // Add auth token interceptor
    this.client.interceptors.request.use(/* ... */);
  }
}
```

**State Management**: Zustand stores in `lib/store/`
```typescript
// lib/store/auth.ts
export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  login: (user, token) => set({ user, token }),
  logout: () => set({ user: null, token: null }),
}));
```

**Form Handling**: React Hook Form + Zod validation
```typescript
const schema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

const form = useForm({
  resolver: zodResolver(schema),
});
```

**Component Organization**:
- `app/` - Pages and layouts
- `components/` - Reusable components
- `lib/` - Utilities, API clients, stores, types
- `hooks/` - Custom React hooks

### Database (Prisma)

**Schema Organization**: Main schema in `schema.prisma`, enums at top
```prisma
enum UserRole {
  ADMIN
  TRADER
  CUSTOMER
}

model User {
  id    String   @id @default(uuid())
  email String   @unique
  role  UserRole @default(CUSTOMER)
}
```

**Migrations**: Always create migrations, never push directly
```bash
npx prisma migrate dev --name descriptive_name
```

**Relations**: Use explicit relation fields
```prisma
model Order {
  id       String @id @default(uuid())
  userId   String
  user     User   @relation(fields: [userId], references: [id])
}
```

## Environment Variables

### Backend (.env)
```env
DATABASE_URL=mysql://user:pass@host:3306/db
JWT_SECRET=secret
JWT_EXPIRE=7d
PORT=4422
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
CORS_ORIGIN=http://localhost:3001
```

### Frontend (.env.local)
```env
NEXT_PUBLIC_API_URL=http://localhost:4422/api/v1
# Or for SSR:
API_URL=http://backend:4422/api/v1
```

## Port Assignments

- Backend API: 4422
- Frontend Client: 3001 (dev: 3004)
- Frontend Trader: 3002
- Frontend Admin: 3003
- Frontend Landing: 3000
- MySQL: 3306

## Testing

- **Backend**: Jest for unit and E2E tests
- **Frontend**: Not currently configured (manual testing)
- **DO NOT** automatically add tests unless explicitly requested

## Deployment

- Production uses Docker Compose on VPS
- SSL certificates via Let's Encrypt
- Nginx reverse proxy for all services
- Automated via GitHub Actions on push to master
