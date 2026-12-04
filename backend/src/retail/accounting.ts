import {
  Controller,
  Get,
  Injectable,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import { IsOptional, IsUUID } from 'class-validator';
import { DatabaseService } from '../database/database.service.js';
import { requireTenantPermission } from '../database/tenant-authorization.js';
import { Prisma } from '../generated/prisma/client.js';
import {
  Identity,
  RetailAuthGuard,
  retailValidation,
  type RetailIdentity,
} from './auth.js';
import { money } from './posting.js';

class JournalQuery {
  @IsOptional() @IsUUID() after?: string;
}

@Injectable()
export class RetailAccounting {
  constructor(private readonly db: DatabaseService) {}

  overview(identity: RetailIdentity) {
    const { businessId, branchId } = identity;
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'reports.read');
      return {
        accounts: await tx.ledgerAccount.findMany({
          where: { businessId },
          orderBy: { code: 'asc' },
        }),
        periods: await tx.accountingPeriod.findMany({
          where: { businessId },
          orderBy: { startDate: 'desc' },
          take: 50,
        }),
        financialAccounts: await tx.financialAccount.findMany({
          where: { businessId, OR: [{ branchId }, { branchId: null }] },
          select: {
            id: true,
            name: true,
            currency: true,
            accountType: true,
            active: true,
            bankAccount_accountId_list: {
              select: {
                id: true,
                bankName: true,
                bankBranch: true,
                lastFour: true,
              },
            },
          },
          orderBy: { name: 'asc' },
        }),
      };
    });
  }

  journal(identity: RetailIdentity, after?: string) {
    const { businessId, branchId } = identity;
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(tx, identity, 'reports.read');
      return tx.journalEntry.findMany({
        where: {
          businessId,
          document: { branchId, status: 'POSTED' },
          status: 'POSTED',
          id: after ? { gt: after } : undefined,
        },
        include: {
          journalLine_entryId_list: {
            include: { account: { select: { code: true, name: true } } },
          },
        },
        take: 50,
        orderBy: { id: 'asc' },
      });
    });
  }

  statement(
    identity: RetailIdentity,
    contactId: string,
    customer: boolean,
    after?: string,
  ) {
    const { businessId, branchId } = identity;
    return this.db.transaction(async (tx) => {
      await requireTenantPermission(
        tx,
        identity,
        customer ? 'customers.manage' : 'suppliers.manage',
      );
      const data = {
        where: { businessId, id: contactId },
        select: { id: true, name: true, code: true },
      };
      const contact = customer
        ? await tx.customer.findFirst(data)
        : await tx.supplier.findFirst(data);
      if (!contact) throw new NotFoundException('Contact unavailable');
      const where = {
        businessId,
        customerId: customer ? contactId : undefined,
        supplierId: customer ? undefined : contactId,
        account: { code: customer ? '1200' : '2100' },
        entry: { status: 'POSTED', document: { branchId, status: 'POSTED' } },
      } satisfies Prisma.JournalLineWhereInput;
      const { _sum } = await tx.journalLine.aggregate({
        where,
        _sum: { debit: true, credit: true },
      });
      const debit = _sum.debit ?? money(0);
      const credit = _sum.credit ?? money(0);
      const entries = await tx.journalLine.findMany({
        where: { ...where, id: after ? { gt: after } : undefined },
        include: {
          entry: {
            select: {
              description: true,
              entryDate: true,
              document: {
                select: { id: true, number: true, documentType: true },
              },
            },
          },
        },
        orderBy: { id: 'asc' },
        take: 50,
      });
      return {
        contact,
        balance: customer ? debit.minus(credit) : credit.minus(debit),
        entries,
      };
    });
  }
}

@Controller('api/v1')
@UseGuards(RetailAuthGuard)
@UsePipes(retailValidation)
export class RetailAccountingController {
  constructor(private readonly accounting: RetailAccounting) {}

  @Get('accounting')
  overview(@Identity() identity: RetailIdentity) {
    return this.accounting.overview(identity);
  }

  @Get('accounting/journal')
  journal(@Identity() identity: RetailIdentity, @Query() query: JournalQuery) {
    return this.accounting.journal(identity, query.after);
  }

  @Get('customers/:id/statement')
  customer(
    @Identity() identity: RetailIdentity,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: JournalQuery,
  ) {
    return this.accounting.statement(identity, id, true, query.after);
  }

  @Get('suppliers/:id/statement')
  supplier(
    @Identity() identity: RetailIdentity,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: JournalQuery,
  ) {
    return this.accounting.statement(identity, id, false, query.after);
  }
}
