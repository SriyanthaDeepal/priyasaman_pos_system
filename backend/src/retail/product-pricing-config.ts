import { BadRequestException, Controller, Get, Post, Body, Param, ParseUUIDPipe, UseGuards, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service.js';
import { requireTenantPermission } from '../database/tenant-authorization.js';
import { Identity, RetailAuthGuard, type RetailIdentity } from './auth.js';
import { Prisma } from '../generated/prisma/client.js';
const marker='Product pricing configuration';
const types=['wholesale','percent','fixed','free','bundle','promo'];
function object(v:unknown):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v))throw new BadRequestException('Invalid pricing configuration');return v as Record<string,unknown>}
function positive(v:unknown){return typeof v==='number'&&Number.isFinite(v)&&v>0&&v<=1e12}
function validDate(v:unknown){return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))}
function validate(body:unknown){
 const v=object(body), wholesale=v.wholesale;
 if(wholesale!==null&&!positive(wholesale))throw new BadRequestException('Invalid wholesale price');
 if(!Array.isArray(v.rules)||v.rules.length>50)throw new BadRequestException('Invalid rules');
 const rules=v.rules.map(raw=>{const r=object(raw);if(typeof r.type!=='string'||!types.includes(r.type)||typeof r.enabled!=='boolean'||typeof r.repeat!=='boolean'||typeof r.scheduled!=='boolean'||!['quantity','customer','both','either'].includes(String(r.condition))||!['retail','wholesale','both'].includes(String(r.priceScope))||!positive(r.minimum)||!positive(r.reward)||!['all','current'].includes(String(r.scope)))throw new BadRequestException('Invalid rule values');
 if(r.type==='wholesale'&&wholesale===null||r.type==='percent'&&Number(r.reward)>100||r.type==='free'&&(!Number.isInteger(r.minimum)||!Number.isInteger(r.reward))||r.scheduled&&(!validDate(r.from)||!validDate(r.to)||String(r.from)>String(r.to)))throw new BadRequestException('Invalid rule conditions');
 return {type:r.type,enabled:r.enabled,repeat:r.repeat,scheduled:r.scheduled,condition:String(r.condition),priceScope:String(r.priceScope),minimum:Number(r.minimum),reward:Number(r.reward),scope:String(r.scope),from:r.scheduled?String(r.from):'',to:r.scheduled?String(r.to):''};
 });return {wholesale:wholesale===null?null:Number(wholesale),rules};
}
export async function setReceiptWholesalePrice(tx:Prisma.TransactionClient,i:RetailIdentity,id:string,wholesale:number){
 await requireTenantPermission(tx,i,'products.manage');
 if(!await tx.variant.findFirst({where:{id,businessId:i.businessId}}))throw new NotFoundException('Product variant unavailable');
 const existing=await tx.promotion.findUnique({where:{id}});
 if(existing&&(existing.businessId!==i.businessId||existing.name!==marker))throw new BadRequestException('Pricing record unavailable');
 const config=validate({wholesale,rules:existing?object(existing.rules).rules:[]});
 const rules=config as Prisma.InputJsonValue;
 if(existing)await tx.promotion.update({where:{id},data:{rules}});
 else await tx.promotion.create({data:{id,businessId:i.businessId,name:marker,startsAt:new Date('1970-01-01'),endsAt:new Date('9999-12-31'),rules}});
 await tx.auditLog.create({data:{businessId:i.businessId,userId:i.userId,action:'product.pricing.configure',details:{id,source:'goods-receipt'}}});
}
@Controller('api/v1/product-pricing-config')
@UseGuards(RetailAuthGuard)
export class ProductPricingConfigController{
 constructor(private readonly db:DatabaseService){}
 @Get() list(@Identity() i:RetailIdentity){return this.db.transaction(async tx=>{await requireTenantPermission(tx,i,'products.manage');const rows=await tx.promotion.findMany({where:{businessId:i.businessId,name:marker},select:{id:true,rules:true}});return rows.map(row=>({variantId:row.id,config:row.rules}))})}
 @Post(':variantId') save(@Identity() i:RetailIdentity,@Param('variantId',ParseUUIDPipe) id:string,@Body() body:unknown){const config=validate(body);return this.db.retryableTransaction(async tx=>{await requireTenantPermission(tx,i,'products.manage');if(!await tx.variant.findFirst({where:{id,businessId:i.businessId}}))throw new NotFoundException('Product variant unavailable');
 const existing=await tx.promotion.findUnique({where:{id}});if(existing&&(existing.businessId!==i.businessId||existing.name!==marker))throw new BadRequestException('Pricing record unavailable');
 const rules=config as Prisma.InputJsonValue;const saved=existing?await tx.promotion.update({where:{id},data:{rules}}):await tx.promotion.create({data:{id,businessId:i.businessId,name:marker,startsAt:new Date('1970-01-01'),endsAt:new Date('9999-12-31'),rules}});
 await tx.auditLog.create({data:{businessId:i.businessId,userId:i.userId,action:'product.pricing.configure',details:{id}}});return {variantId:saved.id,config};
 })}
}
