import {
  Body,
  Controller,
  createParamDecorator,
  ExecutionContext,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Injectable,
  Post,
  UnauthorizedException,
  UseGuards,
  UsePipes,
  ValidationPipe,
  CanActivate,
  HttpException,
} from '@nestjs/common';
import { IsString, IsUUID, Length } from 'class-validator';
import { compare, hash } from 'bcrypt';
import { createHash, randomBytes } from 'node:crypto';
import type { Request } from 'express';
import { DatabaseService } from '../database/database.service.js';
import type { Prisma } from '../generated/prisma/client.js';

export const retailValidation = new ValidationPipe({
  transform: true,
  whitelist: true,
  forbidNonWhitelisted: true,
});

export type RetailIdentity = {
  sessionId: string;
  userId: string;
  businessId: string;
  branchId: string;
  terminalId: string;
};

class LoginDto {
  @IsString() @Length(1, 100) username: string;
  @IsString() @Length(1, 72) password: string;
  @IsUUID() terminalId: string;
}

const digest = (token: string) =>
  createHash('sha256').update(token).digest('hex');
const denied = () =>
  new UnauthorizedException('Invalid credentials or inactive session');
type RetailRequest = Request & { retailIdentity: RetailIdentity };

async function resolveMembership(
  tx: Prisma.TransactionClient,
  userId: string,
  businessId: string,
  branchId: string,
) {
  return tx.membership.findFirst({
    where: {
      userId,
      businessId,
      active: true,
      user: { active: true },
      roleAssignment_membershipId_list: {
        some: { businessId, OR: [{ branchId: null }, { branchId }] },
      },
    },
  });
}

@Injectable()
export class RetailAuth {
  private readonly dummyHash = hash(randomBytes(32).toString('hex'), 12);
  private readonly attempts = new Map<
    string,
    { count: number; until: number }
  >();

  constructor(private readonly db: DatabaseService) {}

  private countAttempt(address: string) {
    const now = Date.now();
    let attempt = this.attempts.get(address);
    if (!attempt || attempt.until <= now) {
      if (this.attempts.size >= 4096) {
        for (const [key, value] of this.attempts) {
          if (value.until <= now) this.attempts.delete(key);
        }
        if (this.attempts.size >= 4096) {
          throw new HttpException(
            'Too many login attempts',
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }
      }
      attempt = { count: 0, until: now + 60_000 };
      this.attempts.set(address, attempt);
    }
    if (++attempt.count > 15) {
      throw new HttpException(
        'Too many login attempts',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  async login(input: LoginDto, address: string) {
    this.countAttempt(address);
    if (Buffer.byteLength(input.password) > 72) throw denied();
    const user = await this.db.client.user.findUnique({
      where: { username: input.username },
    });
    if (
      !(await compare(
        input.password,
        user?.passwordHash ?? (await this.dummyHash),
      )) ||
      !user?.active
    ) {
      throw denied();
    }
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000);
    return this.db.retryableTransaction(async (tx) => {
      const terminal = await tx.terminal.findFirst({
        where: { id: input.terminalId, active: true },
      });
      const current = await tx.user.findUnique({ where: { id: user.id } });
      if (
        !terminal ||
        !current?.active ||
        current.passwordHash !== user.passwordHash
      )
        throw denied();
      const { businessId, branchId, id: terminalId } = terminal;
      const membership = await resolveMembership(
        tx,
        user.id,
        businessId,
        branchId,
      );
      if (!membership) throw denied();
      await tx.authSession.create({
        data: {
          businessId,
          terminalId,
          membershipId: membership.id,
          tokenHash: digest(token),
          expiresAt,
        },
      });
      await tx.auditLog.create({
        data: {
          businessId,
          userId: user.id,
          action: 'auth.login',
          details: { terminalId },
        },
      });
      return {
        token,
        expiresAt,
        userId: user.id,
        fullName: user.fullName,
        businessId,
        branchId,
        terminalId,
      };
    });
  }

  async authenticate(authorization?: string): Promise<RetailIdentity> {
    const match = /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(authorization ?? '');
    if (!match) throw denied();
    return this.db.transaction(async (tx) => {
      const session = await tx.authSession.findUnique({
        where: { tokenHash: digest(match[1]) },
        include: { terminal: true, membership: true },
      });
      if (
        !session?.terminal?.active ||
        session.revokedAt ||
        session.expiresAt <= new Date()
      )
        throw denied();
      const { terminal, membership, businessId } = session;
      if (
        terminal.businessId !== businessId ||
        membership.businessId !== businessId ||
        !(await resolveMembership(
          tx,
          membership.userId,
          businessId,
          terminal.branchId,
        ))
      )
        throw denied();
      return {
        sessionId: session.id,
        userId: membership.userId,
        businessId,
        branchId: terminal.branchId,
        terminalId: terminal.id,
      };
    });
  }

  async logout(identity: RetailIdentity) {
    await this.db.retryableTransaction(async (tx) => {
      const result = await tx.authSession.updateMany({
        where: {
          id: identity.sessionId,
          businessId: identity.businessId,
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });
      if (result.count)
        await tx.auditLog.create({
          data: {
            businessId: identity.businessId,
            userId: identity.userId,
            action: 'auth.logout',
            details: { terminalId: identity.terminalId },
          },
        });
    });
  }
}

@Injectable()
export class RetailAuthGuard implements CanActivate {
  constructor(private readonly auth: RetailAuth) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<RetailRequest>();
    request.retailIdentity = await this.auth.authenticate(
      request.headers.authorization,
    );
    return true;
  }
}

export const Identity = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<RetailRequest>().retailIdentity,
);

export const ClientAddress = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<Request>().socket.remoteAddress ??
    'unknown',
);

@Controller('api/v1/auth')
@UsePipes(retailValidation)
export class RetailAuthController {
  constructor(private readonly auth: RetailAuth) {}

  @Post('login')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  login(@Body() body: LoginDto, @ClientAddress() address: string) {
    return this.auth.login(body, address);
  }

  @Get('me')
  @UseGuards(RetailAuthGuard)
  @Header('Cache-Control', 'no-store')
  me(@Identity() { userId, businessId, branchId, terminalId }: RetailIdentity) {
    return { userId, businessId, branchId, terminalId };
  }

  @Post('logout')
  @UseGuards(RetailAuthGuard)
  @HttpCode(204)
  logout(@Identity() identity: RetailIdentity) {
    return this.auth.logout(identity);
  }
}
