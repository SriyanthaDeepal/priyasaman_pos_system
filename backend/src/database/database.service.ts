import { Injectable, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, Prisma } from '../generated/prisma/client.js';
import { retryTransaction } from './transaction-retry.js';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private instance?: PrismaClient;
  get client(): PrismaClient {
    const url = process.env.DATABASE_URL;
    if (!url) throw new ServiceUnavailableException('Database not configured');
    // The adapter exchanges UTC timestamps. Business-date calculations use the tenant's timezone explicitly.
    return this.instance ??= new PrismaClient({
      adapter: new PrismaPg({ connectionString: url, options: '-c timezone=UTC' }),
    });
  }
  async transaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return this.client.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }
  /** Explicit opt-in: callback must contain only replay-safe database operations. */
  async retryableTransaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return retryTransaction(() => this.transaction(work));
  }
  async onModuleDestroy() { await this.instance?.$disconnect(); }
}
