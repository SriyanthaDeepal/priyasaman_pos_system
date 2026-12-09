// Retail, wholesale and supermarket template. Reserved ranges are intentionally not allocated.
// Keep issued identifiers stable; do not change a category's range after allocation.
export type PluRange = { name: string; si: string; start: number; end: number; department: string };
export const PLU_RANGES: readonly PluRange[] = [
  {"name":"Rice","si":"සහල්","start":1,"end":250,"department":"Groceries"},
  {"name":"Sugar","si":"සීනි","start":251,"end":300,"department":"Groceries"},
  {"name":"Dhal, grains & pulses","si":"පරිප්පු හා ධාන්‍ය","start":301,"end":500,"department":"Groceries"},
  {"name":"Flour & starch","si":"පිටි","start":501,"end":650,"department":"Groceries"},
  {"name":"Salt","si":"ලුණු","start":651,"end":700,"department":"Groceries"},
  {"name":"Other dry staples","si":"අනෙකුත් වියළි ආහාර","start":701,"end":800,"department":"Groceries"},
  {"name":"Spices & seasonings","si":"කුළුබඩු හා තුනපහ","start":1000,"end":1349,"department":"Groceries"},
  {"name":"Cooking oils & fats","si":"තෙල් හා මේද","start":1350,"end":1499,"department":"Groceries"},
  {"name":"Coconut & coconut products","si":"පොල් හා පොල් නිෂ්පාදන","start":1500,"end":1599,"department":"Groceries"},
  {"name":"Sauces, vinegar & pickles","si":"සෝස්, විනාකිරි හා අච්චාරු","start":1600,"end":1749,"department":"Groceries"},
  {"name":"Baking ingredients","si":"බේකරි අමුද්‍රව්‍ය","start":1750,"end":1849,"department":"Groceries"},
  {"name":"Dried seafood","si":"කරවල හා උම්බලකඩ","start":2000,"end":2249,"department":"Groceries"},
  {"name":"Dried fruits & nuts","si":"වියළි පලතුරු හා ඇට","start":2250,"end":2449,"department":"Groceries"},
  {"name":"Noodles & pasta","si":"නූඩ්ල්ස් හා පැස්ටා","start":2450,"end":2549,"department":"Groceries"},
  {"name":"Soya products","si":"සෝයා නිෂ්පාදන","start":2550,"end":2649,"department":"Groceries"},
  {"name":"Canned & instant foods","si":"ටින් හා ක්ෂණික ආහාර","start":2650,"end":2799,"department":"Groceries"},
  {"name":"Jam, honey & spreads","si":"ජෑම් හා පැණි","start":2800,"end":2899,"department":"Groceries"},
  {"name":"Vegetables, roots & fresh herbs","si":"එළවළු, අල හා පලා වර්ග","start":3000,"end":3399,"department":"Vegetables"},
  {"name":"Fresh fruits","si":"නැවුම් පලතුරු","start":3400,"end":3749,"department":"Fruits"},
  {"name":"Meat & poultry","si":"මස් හා කුකුළු මස්","start":4000,"end":4149,"department":"Groceries"},
  {"name":"Fresh fish & seafood","si":"මාළු හා මුහුදු ආහාර","start":4150,"end":4399,"department":"Groceries"},
  {"name":"Dairy products","si":"කිරි නිෂ්පාදන","start":4400,"end":4549,"department":"Groceries"},
  {"name":"Eggs","si":"බිත්තර","start":4550,"end":4599,"department":"Groceries"},
  {"name":"Other frozen & processed foods","si":"අනෙකුත් ශීත කළ හා සැකසූ ආහාර","start":4600,"end":4749,"department":"Groceries"},
  {"name":"Bakery products","si":"බේකරි නිෂ්පාදන","start":5000,"end":5199,"department":"Snacks"},
  {"name":"Prepared & traditional meals","si":"පිසූ හා සාම්ප්‍රදායික ආහාර","start":5200,"end":5349,"department":"Groceries"},
  {"name":"Tea & coffee","si":"තේ හා කෝපි","start":5350,"end":5499,"department":"Beverages"},
  {"name":"Other beverages","si":"අනෙකුත් පාන වර්ග","start":5500,"end":5649,"department":"Beverages"},
  {"name":"Confectionery","si":"රසකැවිලි","start":5650,"end":5749,"department":"Snacks"},
  {"name":"Biscuits & savoury snacks","si":"බිස්කට් හා කෙටි ආහාර","start":5750,"end":5899,"department":"Snacks"},
  {"name":"Personal care & beauty","si":"පුද්ගලික සත්කාර හා රූපලාවණ්‍ය","start":6000,"end":6349,"department":"Personal Care"},
  {"name":"Baby & maternity products","si":"ළදරු හා මාතෘ නිෂ්පාදන","start":6350,"end":6549,"department":"Personal Care"},
  {"name":"Health, hygiene & first aid","si":"සෞඛ්‍ය, සනීපාරක්ෂාව හා ප්‍රථමාධාර","start":6550,"end":6699,"department":"Personal Care"},
  {"name":"Cleaning products & equipment","si":"පිරිසිදු කිරීමේ ද්‍රව්‍ය හා උපකරණ","start":7000,"end":7299,"department":"Household"},
  {"name":"Household paper products","si":"ගෘහ කඩදාසි නිෂ්පාදන","start":7300,"end":7399,"department":"Household"},
  {"name":"Packaging & disposables","si":"ඇසුරුම් හා එක්වර භාවිත භාණ්ඩ","start":7400,"end":7649,"department":"Household"},
  {"name":"Pest control & air fresheners","si":"කෘමි පාලන හා සුවඳකාරක","start":7650,"end":7749,"department":"Household"},
  {"name":"Books & publications","si":"පොත් හා ප්‍රකාශන","start":8000,"end":8299,"department":"Others"},
  {"name":"Stationery, school & office supplies","si":"ලිපි ද්‍රව්‍ය හා පාසල් උපකරණ","start":8300,"end":8749,"department":"Others"},
  {"name":"Kitchenware & tableware","si":"මුළුතැන්ගෙයි උපකරණ හා පිඟන් භාණ්ඩ","start":9000,"end":9249,"department":"Household"},
  {"name":"Household & storage products","si":"ගෘහ හා ගබඩා උපකරණ","start":9250,"end":9499,"department":"Household"},
  {"name":"Pet supplies","si":"සුරතල් සතුන්ගේ නිෂ්පාදන","start":9500,"end":9599,"department":"Others"},
  {"name":"Toys, gifts & seasonal products","si":"සෙල්ලම් බඩු, තෑගි හා සෘතුමය භාණ්ඩ","start":9600,"end":9749,"department":"Others"},
  {"name":"Small general accessories","si":"කුඩා පොදු භාණ්ඩ","start":9750,"end":9849,"department":"Others"},
];
export const PLU_RESERVES = [
  { start: 801, end: 999 },
  { start: 1850, end: 1999 },
  { start: 2900, end: 2999 },
  { start: 3750, end: 3999 },
  { start: 4750, end: 4999 },
  { start: 5900, end: 5999 },
  { start: 6700, end: 6999 },
  { start: 7750, end: 7999 },
  { start: 8750, end: 8999 },
  { start: 9850, end: 9999 },
] as const;
export const pluRange = (category: string) => PLU_RANGES.find(r => r.name.toLowerCase() === category.trim().toLowerCase());
export const formatPlu = (value: number) => String(value).padStart(4, '0');
export function normalizedPlu(value: string): string | undefined {
  const code = value.trim();
  return /^\d{1,4}$/.test(code) && Number(code) > 0 ? code.padStart(4, '0') : undefined;
}
export function nextPlu(category: string, occupied: Iterable<string>): string {
  const range = pluRange(category);
  if (!range) throw new Error('Select a category with an internal barcode range.');
  const used = new Set(Array.from(occupied, normalizedPlu).filter(Boolean));
  for (let n = range.start; n <= range.end; n++) {
    const code = formatPlu(n);
    if (!used.has(code)) return code;
  }
  throw new Error('This category barcode range is full.');
}
export function validPlu(category: string, code: string): boolean {
  const range = pluRange(category);
  return !!range && /^\d{4}$/.test(code) && Number(code) >= range.start && Number(code) <= range.end;
}

import { ConflictException, BadRequestException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import type { RetailIdentity } from './auth.js';

const action = 'product.plu.allocate';
export async function occupiedPlu(tx: Prisma.TransactionClient, businessId: string): Promise<string[]> {
  const rows = await tx.$queryRaw<{ value: string }[]>`
    SELECT value FROM catalog.barcodes
      WHERE business_id = ${businessId}::uuid AND value ~ '^[0-9]{1,4}$'
    UNION SELECT sku AS value FROM catalog.variants
      WHERE business_id = ${businessId}::uuid AND sku ~ '^[0-9]{1,4}$'
    UNION SELECT details->>'code' AS value FROM system.audit_logs
      WHERE business_id = ${businessId}::uuid AND action = ${action}
        AND details->>'code' ~ '^[0-9]{4}$'
  `;
  return [...new Set(rows.map(row => normalizedPlu(row.value)).filter((code): code is string => !!code))];
}
export async function recordGeneratedPlu(tx: Prisma.TransactionClient, identity: RetailIdentity, category: string, code: string) {
  if (!validPlu(category, code)) throw new BadRequestException('Internal barcode is outside the selected category range.');
  if ((await occupiedPlu(tx, identity.businessId)).includes(code)) {
    throw new ConflictException('Internal barcode already allocated. Clear it, reload products and generate a new code.');
  }
  await tx.auditLog.create({ data: {
    businessId: identity.businessId, userId: identity.userId, action,
    details: { code, category },
  } });
}
export async function assertPluNotRemoved(tx: Prisma.TransactionClient, businessId: string, code: string) {
  if (!/^\d{4}$/.test(code)) return;
  const record = await tx.auditLog.findFirst({
    where: { businessId, action, details: { path: ['code'], equals: code } },
    select: { id: true },
  });
  if (record) throw new ConflictException('An issued internal barcode cannot be replaced or removed.');
}
