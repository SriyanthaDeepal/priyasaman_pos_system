const { test }=require("node:test");
const assert=require("node:assert/strict");
const {createConnectorServer,HOST,PORT,validateOrigin}=require("./device-connector-server.cjs");
test("validates origins and prevents unauthorized, malformed and duplicate in-flight requests",async()=>{
  const origin="https://pos.example.test",token="a".repeat(64);
  assert.throws(()=>validateOrigin("https://pos.example.test/path"));
  assert.throws(()=>validateOrigin("http://external.example.test"));
  let jobs=0,release;
  const printers=[{name:"POS58",displayName:"POS58",isDefault:true}];
  const server=createConnectorServer({origin,token,listPrinters:async()=>printers,printReceipt:async()=>{jobs++;await new Promise(r=>{release=r;});}});
  await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(PORT,HOST,resolve);});
  let current;
  const url="http://"+HOST+":"+PORT;
  const headers={Origin:origin,Authorization:"Bearer "+token,"Content-Type":"application/json"};
  const job={deviceName:"POS58",paperSize:"58mm",copies:1,title:"Test",html:"<p>test</p>",styles:""};
  const post=(value,extra={})=>fetch(url+"/receipt",{method:"POST",headers:{...headers,...extra},body:JSON.stringify(value)});
  try{
    assert.equal((await fetch(url+"/printers")).status,403);
    assert.equal((await fetch(url+"/printers",{headers:{...headers,Origin:"https://wrong.example.test"}})).status,403);
    assert.equal((await fetch(url+"/printers",{headers:{Origin:origin}})).status,401);
    assert.equal((await fetch(url+"/printers",{headers:{...headers,Authorization:"Bearer "+"b".repeat(64)}})).status,401);
    const preflight=await fetch(url+"/receipt",{method:"OPTIONS",headers:{Origin:origin,"Access-Control-Request-Method":"POST","Access-Control-Request-Headers":"authorization,content-type"}});
    assert.equal(preflight.status,204);assert.equal(preflight.headers.get("access-control-allow-origin"),origin);
    const good=await fetch(url+"/printers",{headers});assert.equal(good.status,200);assert.deepEqual(await good.json(),{printers});
    assert.equal((await post({...job,deviceName:""})).status,400);
    assert.equal((await post({...job,copies:4})).status,400);
    assert.equal((await post(job,{Origin:"https://wrong.example.test"})).status,403);
    assert.equal(jobs,0);
    current=post(job);
    for(let i=0;i<100&&!release;i++)await new Promise(r=>setTimeout(r,10));
    assert.equal(jobs,1);assert.equal((await post(job)).status,409);
    release();assert.equal((await current).status,200);assert.equal(jobs,1);
  }finally{
    release?.();
    await current?.catch(()=>{});
    await new Promise(resolve=>server.close(resolve));
  }
});
