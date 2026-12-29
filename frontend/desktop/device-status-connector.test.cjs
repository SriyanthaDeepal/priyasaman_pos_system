const test=require("node:test");
const assert=require("node:assert/strict");
const {createStatusServer,presence,HOST,PORT}=require("./device-status-connector.cjs");
const origin="https://pos.example",token="a".repeat(64);
const id="USB\\VID_0483&PID_5743\\7&3321&0&3";
test("matches only present physical devices",()=>{
  assert.equal(presence([id],1155,22339),"connected");
  assert.equal(presence([],1155,22339),"disconnected");
  assert.equal(presence([id,id+"B"],1155,22339),"unknown");
  assert.equal(presence(["USB\\VID_0483&PID_5743&MI_00\\123"],1155,22339),"disconnected");
  assert.equal(presence([id],1155,22339,"wrong"),"disconnected");
});
test("authenticated read-only presence changes with connection",async()=>{
  let ids=[id];
  const server=createStatusServer({origin,token,readUsb:async()=>ids});
  await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(PORT,HOST,resolve);});
  const url="http://"+HOST+":"+PORT;
  const headers={Origin:origin,Authorization:"Bearer "+token};
  const status=async()=>{const res=await fetch(url+"/usb-presence?vid=1155&pid=22339",{headers});assert.equal(res.status,200);return (await res.json()).state;};
  const wait=()=>new Promise(resolve=>setTimeout(resolve,1300));
  try{
    assert.equal((await fetch(url+"/health",{headers:{...headers,Origin:"https://other.example"}})).status,403);
    assert.equal((await fetch(url+"/health",{headers:{Origin:origin}})).status,401);
    assert.equal((await fetch(url+"/receipt",{method:"POST",headers})).status,404);
    assert.equal(await status(),"connected");
    ids=[];await wait();assert.equal(await status(),"disconnected");
    ids=[id];await wait();assert.equal(await status(),"connected");
  }finally{await new Promise(resolve=>server.close(resolve));}
});
