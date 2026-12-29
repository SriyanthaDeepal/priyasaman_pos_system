// Loopback-only authenticated Windows printer bridge. The allowed POS origin
// and one-time pairing secret are chosen locally, not by a remote request.
const http = require("node:http");
const { timingSafeEqual } = require("node:crypto");
const HOST = "127.0.0.1";
const PORT = 17654;
const MAX_BODY = 8_200_000;
const allowedPapers = new Set(["58mm","80mm","A4"]);
function validateOrigin(value) {
  const url = new URL(value);
  if (url.origin !== value || !(url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)))) {
    throw new Error("Use the exact HTTPS POS origin, without a path or trailing slash (HTTP loopback is allowed for development).");
  }
  return url.origin;
}
function validJob(job) {
  return job && typeof job === "object" && !Array.isArray(job) &&
    allowedPapers.has(job.paperSize) && typeof job.deviceName === "string" &&
    job.deviceName.trim().length > 0 && job.deviceName.length <= 512 &&
    typeof job.html === "string" && job.html.length <= 4_000_000 &&
    typeof job.styles === "string" && job.styles.length <= 4_000_000 &&
    typeof job.title === "string" && job.title.length <= 240 &&
    Number.isInteger(job.copies) && job.copies >= 1 && job.copies <= 3;
}
function createConnectorServer({ origin, token, listPrinters, printReceipt }) {
  origin = validateOrigin(origin);
  if (!/^[a-f0-9]{64}$/.test(token)) throw new Error("Invalid connector token.");
  const expected = Buffer.from("Bearer " + token);
  let activePrint = false;
  const server = http.createServer(async (req, res) => {
    const reply = (status, body) => {
      if (res.destroyed) return;
      res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
      res.end(JSON.stringify(body));
    };
    if (req.headers.host !== HOST + ":" + PORT || req.headers.origin !== origin) {
      reply(403, {error:"POS origin not authorized."});return;
    }
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    if (req.method === "OPTIONS" && ["/printers","/receipt"].includes(req.url)) {
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
      res.writeHead(204);res.end();return;
    }
    const supplied = Buffer.from(String(req.headers.authorization || ""));
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
      reply(401,{error:"Pair the device connector again with its local code."});return;
    }
    try {
      if (req.method === "GET" && req.url === "/printers") {
        const printers=await listPrinters();
        reply(200,{printers});return;
      }
      if (req.method !== "POST" || req.url !== "/receipt") {reply(404,{error:"Unknown connector endpoint."});return;}
      if (!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"]||"")) {reply(415,{error:"JSON required."});return;}
      if (Number(req.headers["content-length"]||0)>MAX_BODY) {reply(413,{error:"Receipt too large."});req.resume();return;}
      if (activePrint) {reply(409,{error:"A printer job is already in progress."});req.resume();return;}
      activePrint=true;
      try {
        const chunks=[];let size=0;
        for await (const chunk of req) {
          size+=chunk.length;
          if(size>MAX_BODY){reply(413,{error:"Receipt too large."});return;}
          chunks.push(chunk);
        }
        let job;
        try {job=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{reply(400,{error:"Invalid JSON."});return;}
        if(!validJob(job)){reply(400,{error:"Select an installed printer and valid receipt format."});return;}
        // Do not pass extra client-controlled settings into the native service.
        const {deviceName,paperSize,copies,html,styles,title}=job;
        await printReceipt({deviceName,paperSize,copies,html,styles,title});
        reply(200,{accepted:true});
      }finally{activePrint=false;}
    }catch(error){reply(502,{error:error instanceof Error?error.message:"Printer operation failed."});}
  });
  server.requestTimeout=15000;
  server.headersTimeout=10000;
  return server;
}
module.exports={HOST,PORT,validateOrigin,createConnectorServer};
