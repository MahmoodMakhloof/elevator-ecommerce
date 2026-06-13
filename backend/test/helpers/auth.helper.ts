import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../src/prisma/prisma.service';
import { getJwtSecret } from '../../src/common/config/jwt.config';

export type Role = 'ADMIN' | 'TRADER' | 'CUSTOMER' | 'CABIN_MANUFACTURER' | 'FINANCE';

export interface TestActor {
  id: string;
  email: string;
  role: Role;
  token: string;
  traderProfileId?: string;
}

/** Default password used for every actor created via createActor. */
export const ACTOR_PASSWORD = 'Password123!';

let counter = 0;

/** Creates a real user in the test DB and returns a real signed JWT for them. */
export async function createActor(
  app: INestApplication,
  role: Role,
  overrides: Record<string, any> = {},
): Promise<TestActor> {
  const prisma = app.get(PrismaService);
  counter += 1;
  const { email: emailOverride, ...rest } = overrides;
  const email =
    emailOverride ?? `${role.toLowerCase()}-${counter}-${process.pid}@test.local`;

  const user = await prisma.user.create({
    data: {
      email,
      password: await bcrypt.hash(ACTOR_PASSWORD, 4),
      name: `Test ${role} ${counter}`,
      role,
      isActive: true,
      ...rest,
    },
  });

  let traderProfileId: string | undefined;
  if (role === 'TRADER' || role === 'CABIN_MANUFACTURER') {
    const profile = await prisma.traderProfile.create({
      data: {
        userId: user.id,
        companyName: `Test Co ${counter}`,
        companySlug: `test-co-${counter}-${process.pid}`,
        isVerified: true,
        isActive: true,
        isCabinManufacturer: role === 'CABIN_MANUFACTURER',
      },
    });
    traderProfileId = profile.id;
  }

  const jwt = new JwtService({ secret: getJwtSecret() });
  const token = jwt.sign(
    { sub: user.id, email: user.email, role: user.role },
    { expiresIn: '1h' },
  );

  return { id: user.id, email, role, token, traderProfileId };
}

/** Convenience: spread into supertest .set() — e.g. .set(auth(actor)). */
export const auth = (t: TestActor) => ({ Authorization: `Bearer ${t.token}` });
