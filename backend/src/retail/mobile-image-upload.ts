import { BadRequestException, Controller, Get, Post, Body, Param, UseGuards, Injectable, NotFoundException, ServiceUnavailableException, OnModuleDestroy } from '@nestjs/common';
import { createServer, type Server } from 'node:http';
import { networkInterfaces } from 'node:os';
import { randomBytes } from 'node:crypto';
import bwipjs from 'bwip-js';
import { Identity, RetailAuthGuard, type RetailIdentity } from './auth.js';
import { DatabaseService } from '../database/database.service.js';
import { requireTenantPermission } from '../database/tenant-authorization.js';

const limit=2*1024*1024;
const privateIp=(ip:string)=>/^10\./.test(ip)||/^192\.168\./.test(ip)||/^172\.(1[6-9]|2\d|3[01])\./.test(ip);
const mime=(b:Buffer)=>b.subarray(0,8).toString('hex')==='89504e470d0a1a0a'?'image/png':b.subarray(0,3).toString('hex')==='ffd8ff'?'image/jpeg':b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP'?'image/webp':/^GIF8[79]a$/.test(b.toString('ascii',0,6))?'image/gif':null;
type Session={id:string;owner:string;business:string;draft:string;expires:number;slots:number;images:string[];server:Server;timer:ReturnType<typeof setTimeout>;url:string;busy:boolean};
const page=String.raw`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Product image upload</title><style>body{font:16px system-ui;margin:0;background:#f0f5f2;color:#163a29}main{max-width:420px;margin:24px auto;padding:20px;background:white;border-radius:12px}h1{font-size:22px}label,button{display:block;padding:14px;margin:12px 0;border:1px solid #a8cdb5;border-radius:8px;background:#edf5ef;text-align:center}button{width:100%;background:#004535;color:white;font:inherit}input{max-width:100%}img{width:80px;height:80px;object-fit:contain}p{line-height:1.5}</style></head><body><main><h1>Priyasaman POS</h1><h2>Product images</h2><label>Take photo<input id="camera" type="file" accept="image/*" capture="environment"></label><label>Choose photos<input id="gallery" type="file" accept="image/*" multiple></label><div id="preview"></div><p id="status" role="status">Choose up to the available image limit.</p><button id="send">Send to POS</button></main><script>
const files=[];const status=document.getElementById('status');const preview=document.getElementById('preview');const send=document.getElementById('send');
for(const id of ['camera','gallery'])document.getElementById(id).onchange=e=>{for(const f of e.target.files){if(files.length>=5)break;files.push(f);const im=document.createElement('img');im.src=URL.createObjectURL(f);preview.append(im)}status.textContent=files.length+' selected';e.target.value=''};
async function prepare(f){if(f.size<=2097152&&['image/jpeg','image/png','image/webp','image/gif'].includes(f.type))return f;const im=new Image();const url=URL.createObjectURL(f);try{im.src=url;await im.decode();const c=document.createElement('canvas');const scale=Math.min(1,1600/Math.max(im.width,im.height));c.width=Math.max(1,Math.round(im.width*scale));c.height=Math.max(1,Math.round(im.height*scale));c.getContext('2d').drawImage(im,0,0,c.width,c.height);for(const q of [.85,.7,.5,.35]){const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',q));if(blob&&blob.size<=2097152)return blob}throw Error('Image too large')}finally{URL.revokeObjectURL(url)}}
send.onclick=async()=>{send.disabled=true;try{while(files.length){const blob=await prepare(files[0]);const res=await fetch(location.pathname,{method:'POST',body:blob,headers:{'Content-Type':blob.type}});if(!res.ok)throw Error(await res.text());files.shift();const im=preview.firstChild;if(im){URL.revokeObjectURL(im.src);im.remove()}}status.textContent='Images sent. Confirm them on the POS.'}catch(e){status.textContent=e.message}finally{send.disabled=false}};
</script></body></html>`;
@Injectable()
export class MobileImageUpload implements OnModuleDestroy {
 private sessions=new Map<string,Session>();
 constructor(private readonly db:DatabaseService){}
 private async allowed(i:RetailIdentity){await this.db.transaction(tx=>requireTenantPermission(tx,i,'products.manage'))}
 private close(s:Session){clearTimeout(s.timer);s.server.close();s.server.closeAllConnections();this.sessions.delete(s.id)}
 onModuleDestroy(){for(const s of this.sessions.values())this.close(s)}
 private own(i:RetailIdentity,id:string){const s=this.sessions.get(id);if(!s||s.owner!==i.sessionId||s.business!==i.businessId||s.expires<=Date.now())throw new NotFoundException('Upload session expired');return s}
 async start(i:RetailIdentity,body:{draft?:unknown;slots?:unknown}){
  await this.allowed(i);
  if(typeof body?.draft!=='string'||body.draft.length<1||body.draft.length>100||typeof body.slots!=='number'||!Number.isInteger(body.slots)||body.slots<1||body.slots>5)throw new BadRequestException('Invalid image upload request');
  for(const s of this.sessions.values())if(s.owner===i.sessionId)this.close(s);
  if(this.sessions.size>=16)throw new ServiceUnavailableException('Too many upload sessions');
  const ips=Object.values(networkInterfaces()).flatMap(v=>v??[]).filter(v=>v.family==='IPv4'&&!v.internal&&privateIp(v.address)).map(v=>v.address);
  const configured=process.env.POS_MOBILE_UPLOAD_HOST;
  const host=configured&&ips.includes(configured)?configured:ips[0];
  if(!host)throw new ServiceUnavailableException('No private local network address found. Connect the POS to the same Wi-Fi or hotspot as your phone.');
  const id=randomBytes(24).toString('hex'),path='/upload/'+id;
  const s:Session={id,owner:i.sessionId,business:i.businessId,draft:body.draft,slots:body.slots,images:[],expires:Date.now()+300000,server:undefined as unknown as Server,timer:undefined as unknown as ReturnType<typeof setTimeout>,url:'',busy:false};
  const server=createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src blob: data:; connect-src 'self'; form-action 'none'; frame-ancestors 'none'");
    if(req.url!==path||Date.now()>=s.expires){res.writeHead(404).end('Session unavailable');return}
    if(req.method==='GET'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(page);return}
    if(req.method!=='POST'){res.writeHead(405).end();return}
    if(s.busy||s.images.length>=s.slots){res.writeHead(409).end('Image limit reached or another upload is in progress');return}
    s.busy=true;
    try{const chunks:Buffer[]=[];let size=0;for await(const chunk of req){const b=Buffer.from(chunk);size+=b.length;if(size>limit){res.writeHead(413).end('Image exceeds 2 MB');return}chunks.push(b)}
      const bytes=Buffer.concat(chunks),type=mime(bytes);if(!type||req.headers['content-type']!==type){res.writeHead(400).end('Unsupported image');return}
      if(Date.now()>=s.expires||!this.sessions.has(id)){res.writeHead(410).end('Session expired');return}
      const image='data:'+type+';base64,'+bytes.toString('base64');if(s.images.includes(image)){res.writeHead(409).end('Duplicate image');return}
      s.images.push(image);res.end('OK');
    }catch{if(!res.headersSent)res.writeHead(400).end('Upload interrupted')}finally{s.busy=false}
  });
  s.server=server;server.requestTimeout=30000;server.headersTimeout=10000;server.maxConnections=8;
  await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,host,()=>{server.removeListener('error',reject);resolve()})});
  const address=server.address();if(!address||typeof address==='string'){server.close();throw new ServiceUnavailableException('Local upload server unavailable')}
  s.url='http://'+host+':'+address.port+path;
  s.timer=setTimeout(()=>this.close(s),300000);s.timer.unref();this.sessions.set(id,s);
  try{const png=await bwipjs.toBuffer({bcid:'qrcode',text:s.url,scale:4,paddingwidth:12,paddingheight:12});return {id,url:s.url,qr:'data:image/png;base64,'+png.toString('base64'),expires:s.expires,slots:s.slots}}
  catch{this.close(s);throw new ServiceUnavailableException('QR generation failed')}
 }
 async status(i:RetailIdentity,id:string){await this.allowed(i);const s=this.own(i,id);return {images:s.images,expires:s.expires,slots:s.slots}}
 async cancel(i:RetailIdentity,id:string){const s=this.own(i,id);this.close(s);return {closed:true}}
}
@Controller('api/v1/product-image-upload')
@UseGuards(RetailAuthGuard)
export class MobileImageUploadController {
 constructor(private readonly uploads:MobileImageUpload){}
 @Post() start(@Identity() i:RetailIdentity,@Body() body:{draft?:unknown;slots?:unknown}){return this.uploads.start(i,body)}
 @Get(':id') status(@Identity() i:RetailIdentity,@Param('id') id:string){return this.uploads.status(i,id)}
 @Post(':id/close') close(@Identity() i:RetailIdentity,@Param('id') id:string){return this.uploads.cancel(i,id)}
}
