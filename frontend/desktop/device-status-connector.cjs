// Windows-only USB presence companion. No Electron, print jobs or driver changes.
const http = require("node:http");
const { timingSafeEqual, randomBytes } = require("node:crypto");
const { execFile } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { validateOrigin } = require("./device-connector-server.cjs");
const HOST = "127.0.0.1", PORT = 17655;
const powershell = "$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[System.Text.Encoding]::UTF8; $ids=@(Get-PnpDevice -PresentOnly | Where-Object {$_.InstanceId -match '^USB\\\\VID_[0-9A-F]{4}&PID_[0-9A-F]{4}\\\\'} | ForEach-Object {$_.InstanceId}); ConvertTo-Json -InputObject $ids -Compress";
function listPresentUsb() {
  return new Promise((resolve,reject)=>{
    const exe=path.join(process.env.SystemRoot || "C:\\Windows","System32","WindowsPowerShell","v1.0","powershell.exe");
    execFile(exe,["-NoLogo","-NoProfile","-NonInteractive","-Command",powershell],{windowsHide:true,timeout:6000,maxBuffer:1024*1024,encoding:"utf8"},(error,stdout)=>{
      if(error){reject(error);return;}
      try{
        const ids=JSON.parse(stdout.trim());
        if(!Array.isArray(ids)||ids.some(id=>typeof id!=="string"))throw Error("Invalid Windows USB device list.");
        resolve(ids);
      }catch(error){reject(error);}
    });
  });
}
function presence(ids,vid,pid,serial){
  const hex=n=>n.toString(16).padStart(4,"0").toUpperCase();
  const prefix="USB\\VID_"+hex(vid)+"&PID_"+hex(pid)+"\\";
  const matching=new Set(ids.map(id=>id.toUpperCase()).filter(id=>id.startsWith(prefix)&&(!serial||id.slice(prefix.length)===serial.toUpperCase())));
  return matching.size===1?"connected":matching.size===0?"disconnected":"unknown";
}
function createStatusServer({origin,token,readUsb=listPresentUsb}){
  origin=validateOrigin(origin);
  if(!/^[a-f0-9]{64}$/.test(token))throw Error("Invalid status connector token.");
  const expected=Buffer.from("Bearer "+token);
  let snapshot, expires=0, pending;
  // Limit Windows enumeration to one process at a time; share recent snapshots.
  async function devices(){
    if(snapshot&&Date.now()<expires)return snapshot;
    if(!pending)pending=Promise.resolve().then(readUsb).then(ids=>{snapshot=ids;expires=Date.now()+1200;return ids;}).finally(()=>{pending=undefined;});
    return pending;
  }
  const server=http.createServer(async(req,res)=>{
    const reply=(code,body)=>{if(!res.destroyed){res.writeHead(code,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});res.end(JSON.stringify(body));}};
    if(req.headers.host!==HOST+":"+PORT||req.headers.origin!==origin){reply(403,{error:"POS origin not authorized."});return;}
    res.setHeader("Access-Control-Allow-Origin",origin);res.setHeader("Vary","Origin");
    let url;
    try{url=new URL(req.url,"http://"+HOST+":"+PORT);}catch{reply(400,{error:"Invalid request."});return;}
    if(!["/health","/usb-presence"].includes(url.pathname)){reply(404,{error:"Unknown status endpoint."});return;}
    if(req.method==="OPTIONS"){
      res.setHeader("Access-Control-Allow-Methods","GET, OPTIONS");res.setHeader("Access-Control-Allow-Headers","Authorization");
      if(req.headers["access-control-request-private-network"]==="true")res.setHeader("Access-Control-Allow-Private-Network","true");
      res.writeHead(204);res.end();return;
    }
    const supplied=Buffer.from(String(req.headers.authorization||""));
    if(supplied.length!==expected.length||!timingSafeEqual(supplied,expected)){reply(401,{error:"Pair status connector first."});return;}
    if(req.method!=="GET"){reply(405,{error:"Read-only status connector."});return;}
    try{
      if(url.pathname==="/health"){await devices();reply(200,{ready:true});return;}
      const v=url.searchParams.get("vid"),p=url.searchParams.get("pid"),serial=url.searchParams.get("serial")||"";
      if(v===null||p===null||!/^\d{1,5}$/.test(v)||!/^\d{1,5}$/.test(p)||Number(v)>65535||Number(p)>65535||serial.length>256){reply(400,{error:"Invalid USB identity."});return;}
      reply(200,{state:presence(await devices(),Number(v),Number(p),serial)});
    }catch{reply(503,{error:"Windows USB detection unavailable."});}
  });
  server.requestTimeout=12000;server.headersTimeout=5000;
  return server;
}
async function start(){
  if(process.platform!=="win32")throw Error("This status-only connector runs on Windows.");
  const index=process.argv.indexOf("--origin");
  const dir=path.join(process.env.LOCALAPPDATA||require("node:os").homedir(),"Priyasaman Device Status");
  fs.mkdirSync(dir,{recursive:true});
  const originFile=path.join(dir,"origin.txt");
  let input=index>=0?process.argv[index+1]:process.env.POS_CONNECTOR_ORIGIN;
  if(!input){try{input=fs.readFileSync(originFile,"utf8").trim();}catch(error){if(error.code!=="ENOENT")throw error;}}
  if(!input){
    const readline=require("node:readline/promises").createInterface({input:process.stdin,output:process.stdout});
    try{input=(await readline.question("POS website URL: ")).trim();}finally{readline.close();}
  }
  // Save the exact trusted origin once; a different site requires an explicit local reconfiguration.
  const parsed=new URL(input);
  const origin=validateOrigin(parsed.origin);
  fs.writeFileSync(originFile,origin,{mode:0o600});
  const file=path.join(dir,"pairing-token.txt");
  let token;
  try{token=fs.readFileSync(file,"utf8").trim();}catch(error){if(error.code!=="ENOENT")throw error;token=randomBytes(32).toString("hex");fs.writeFileSync(file,token,{flag:"wx",mode:0o600});}
  const server=createStatusServer({origin,token});
  server.on("error",error=>{console.error(error.message);process.exitCode=1;});
  server.listen(PORT,HOST,()=>{
    console.log("Priyasaman Device Status ready (read-only).");
    console.log("Authorized POS origin:",origin);
    console.log("Pairing code:",token);
    console.log("Keep this window open while using POS. Ctrl+C stops detection.");
  });
}
if(require.main===module){start().catch(error=>{console.error(error.message);process.exitCode=1;});}
module.exports={createStatusServer,presence,HOST,PORT};
