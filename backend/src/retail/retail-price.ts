import {ConflictException,NotFoundException} from '@nestjs/common';
import {Prisma} from '../generated/prisma/client.js';
export async function setRetailPrice(
  tx: Prisma.TransactionClient,
  businessId: string,
  productUnitId: string,
  priceListId: string,
  amount: string,
) {
  if (
    !(await tx.priceList.findFirst({ where: { id: priceListId, businessId } }))
  ) {
    throw new NotFoundException('Price list unavailable');
  }
  const now = new Date();
  const prices = await tx.productPrice.findMany({
    where: {
      businessId,
      productUnitId,
      priceListId,
      OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
    },
    take: 2,
  });
  if (prices.length > 1 || prices.some((price) => price.effectiveFrom > now)) {
    throw new ConflictException('Product has overlapping or scheduled prices');
  }
  const [price] = prices;
  if (price?.amount.eq(amount)) return;
  if (price) {
    if (price.effectiveFrom >= now)
      throw new ConflictException('Price was just changed. Retry the request.');
    await tx.productPrice.update({
      where: { id: price.id },
      data: { effectiveTo: now },
    });
  }
  await tx.productPrice.create({
    data: {
      businessId,
      productUnitId,
      priceListId,
      amount,
      effectiveFrom: now,
    },
  });
}
