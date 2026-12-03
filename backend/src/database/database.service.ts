import { Injectable, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, Prisma } from '../generated/prisma/client.js';
@Injectable()
export class DatabaseService implements OnModuleDestroy {
 private instance?: PrismaClient;
 get client(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) throw new ServiceUnavailableException('Database not configured');
  return this.instance ??= new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
 }
 async transaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return this.client.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
 }
 async onModuleDestroy() { await this.instance?.$disconnect(); }
}
