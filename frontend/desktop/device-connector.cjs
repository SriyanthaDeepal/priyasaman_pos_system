// Run separately from the desktop POS: npm run device-connector -- --origin https://your-pos.example
const { app, BrowserWindow } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const { HOST, PORT, validateOrigin, createConnectorServer } = require("./device-connector-server.cjs");
const {listPrinters,printReceipt}=require("./receipt-printer.cjs");
app.setName("Priyasaman Device Connector");
let server;
async function start(){
  const index=process.argv.indexOf("--origin");
  const configuredOrigin=index>=0?process.argv[index+1]:process.env.POS_CONNECTOR_ORIGIN;
  if(!configuredOrigin)throw new Error("Supply the POS site origin: npm run device-connector -- --origin https://your-pos.example");
  const origin=validateOrigin(configuredOrigin);
  const folder=app.getPath("userData");
  fs.mkdirSync(folder,{recursive:true});
  const file=path.join(folder,"pairing-token.txt");
  let token;
  try{token=fs.readFileSync(file,"utf8").trim();}catch(error){
    if(error.code!=="ENOENT")throw error;
    token=randomBytes(32).toString("hex");
    fs.writeFileSync(file,token,{mode:0o600,flag:"wx"});
  }
  if(!/^[a-f0-9]{64}$/.test(token))throw new Error("Invalid saved connector token. Stop the connector and remove its pairing-token.txt file to reset pairing.");
  const win=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
  win.webContents.setWindowOpenHandler(()=>({action:"deny"}));
  await win.loadURL("about:blank");
  server=createConnectorServer({origin,token,listPrinters:()=>listPrinters(win),printReceipt:job=>printReceipt(win,job)});
  await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(PORT,HOST,resolve);});
  console.log("Priyasaman Device Connector ready.");
  console.log("Authorized POS origin:",origin);
  console.log("Pairing code (enter once in POS Device Connection):",token);
  console.log("Keep this process running. Press Ctrl+C to stop.");
}
app.whenReady().then(start).catch(error=>{console.error(error.message);app.quit();});
app.on("window-all-closed",()=>app.quit());
app.on("before-quit",()=>server?.close());
process.on("SIGINT",()=>app.quit());
process.on("SIGTERM",()=>app.quit());
