const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const ts=require('typescript');
function loadHours(){const scope={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/outlet-hours.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,scope);return scope.exports;}
function loadMenuAdmin(){const scope={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/menu-admin.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,scope);return scope.exports;}
function route(allowed=true,outletPatch={}){const writes=[];const outlet={id:'badagaon-id',slug:'badagaon',is_open:false,pause_until:'2099-01-01T00:00:00Z',...outletPatch};let target;const client={from(table){const q={select(){return q;},update(patch){writes.push({table,patch});return q;},eq(column,value){target={column,value};return q;},single:async()=>({data:{...outlet,...writes.at(-1).patch},error:null})};return q;}};const hours=loadHours();const menuAdmin=loadMenuAdmin();const modules={'next/server':{NextResponse:{json:(data,options)=>({data,status:options?.status||200,headers:options?.headers||{}})}},'@/lib/access':{authorize:async(id,_brand,req)=>{assert.equal(id,outlet.id);assert.ok(req);return allowed?{client,brand:false}:null;}},'@/lib/menu-admin':menuAdmin,'@/lib/outlet-hours':hours,'@/lib/server-db':{getMenuBundle:async slug=>{assert.equal(slug,'badagaon');return {outlet};}}};const scope={exports:{},require:name=>modules[name],Date,Number,Error,Object};vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/app/api/menu/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,scope);return{writes,target:()=>target,get:(url='https://example.test/api/menu?outlet=badagaon')=>scope.exports.GET({nextUrl:new URL(url)}),patch:body=>scope.exports.PATCH({headers:new Headers(),json:async()=>({action:'update_outlet',outletSlug:'badagaon',...body})})};}
test('resume reopens a manually closed outlet and clears its pause',async()=>{const r=route();const result=await r.patch({pause_minutes:0});assert.equal(result.status,200);assert.equal(result.data.outlet.is_open,true);assert.equal(result.data.outlet.pause_until,null);assert.equal(r.target().value,'badagaon-id');});
test('pause saves a bounded deadline on the current outlet',async()=>{const r=route();const start=Date.now();const result=await r.patch({pause_minutes:30});assert.equal(result.status,200);assert.ok(Date.parse(result.data.outlet.pause_until)>=start+30*60000);assert.ok(Date.parse(result.data.outlet.pause_until)<Date.now()+31*60000);});
test('manual reopen clears an existing pause and recovers paused outlet status',async()=>{const r=route(true,{status:'paused'});const result=await r.patch({is_open:true});assert.equal(result.data.outlet.is_open,true);assert.equal(result.data.outlet.pause_until,null);assert.equal(result.data.outlet.status,'active');});
test('invalid pause durations never mutate the outlet',async()=>{for(const pause_minutes of [-1,1441,1.5,'30']){const r=route();assert.equal((await r.patch({pause_minutes})).status,400);assert.equal(r.writes.length,0);}});
test('unauthorized caller cannot pause or resume',async()=>{const r=route(false);assert.equal((await r.patch({pause_minutes:0})).status,403);assert.equal(r.writes.length,0);});
test('timings update saves valid IST hours, syncs opening_hours when present, and rejects invalid schedules',async()=>{
  const r=route(true,{opening_hours:{mon:{open:'11:00',close:'21:30'},tue:{open:'11:00',close:'21:30'}}});
  const ok=await r.patch({timings:{open:'10:30',close:'23:00'}});
  assert.equal(ok.status,200);
  assert.equal(ok.data.outlet.timings.open,'10:30');
  assert.equal(ok.data.outlet.timings.close,'23:00');
  assert.equal(ok.data.outlet.opening_hours.mon.open,'10:30');
  assert.equal(ok.data.outlet.opening_hours.mon.close,'23:00');
  assert.equal(ok.headers['Cache-Control'],'no-store');
  const got=await r.get();
  assert.equal(got.headers['Cache-Control'],'no-store');
  for(const bad of [{open:'11:00',close:'11:00'},{open:'25:00',close:'23:00'},{open:'11:00',close:'bad'},{open:1100,close:'23:00'}]){
    const badRoute=route();
    assert.equal((await badRoute.patch({timings:bad})).status,400);
    assert.equal(badRoute.writes.length,0);
  }
});
test('outletHours supports 24:00 close, overnight service, and reports clear close reasons',()=>{
  const {outletHours,normalizeTimeString}=loadHours();
  assert.equal(normalizeTimeString('11:00 AM'),'11:00');
  assert.equal(normalizeTimeString('11:30 PM'),'23:30');
  assert.equal(normalizeTimeString('13:00 PM'),null);
  const base={id:'1',slug:'s',name:'S',address:'',area:'',lat:0,lng:0,phone:'',is_open:true,prep_time_min:20,delivery_radius_km:5,delivery_polygon:null,min_order:0,gst_percent:0,platform_fee:0,delivery_fee_rules:{base_fee:0,free_above:0,per_km_above_3km:0},timings:{open:'11:00',close:'24:00'},pause_until:null};
  assert.equal(outletHours(base,new Date('2026-12-10T18:00:00Z')).open,true); // 23:30 IST
  const overnight={...base,timings:{open:'11:00',close:'01:00'}};
  assert.equal(outletHours(overnight,new Date('2026-12-10T19:00:00Z')).open,true); // 00:30 IST
  const closedAfterOvernight=outletHours(overnight,new Date('2026-12-10T20:00:00Z')); // 01:30 IST
  assert.equal(closedAfterOvernight.open,false);
  assert.equal(closedAfterOvernight.reason,'outside_hours');
  assert.equal(outletHours({...base,is_open:false},new Date('2026-12-10T10:00:00Z')).reason,'manual_closed');
  assert.equal(outletHours({...base,pause_until:'2099-01-01T00:00:00Z'},new Date('2026-12-10T10:00:00Z')).reason,'paused');
  assert.equal(outletHours({...base,timings:{open:'',close:''}},new Date('2026-12-10T10:00:00Z')).reason,'hours_missing');
});
function controlHandler(fetch,getSupabaseBrowserClient){const source=fs.readFileSync('src/app/merchant/page.tsx','utf8');const begin=source.indexOf('  const handleUpdateOutletControls =');const end=source.indexOf('  // Simulate an incoming',begin);const errors=[],saving=[],outlets=[];const scope={exports:{},fetch,AbortController,setTimeout,clearTimeout,Error,controlPending:{current:false},controlRevision:{current:0},setSavingControls:v=>saving.push(v),setControlError:v=>errors.push(v),setControlMessage:()=>{},setOutlet:v=>outlets.push(v),notifyRealtimeUpdate:()=>{},merchantSlug:'badagaon',outletHours:()=>({label:'Closes at 21:30'}),...(getSupabaseBrowserClient?{getSupabaseBrowserClient}:{})};vm.runInNewContext(ts.transpileModule(source.slice(begin,end)+';exports.run=handleUpdateOutletControls;',{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,scope);return{run:scope.exports.run,errors,saving,outlets};}
test('failed save displays the server error and clears saving feedback',async()=>{const h=controlHandler(async()=>({ok:false,json:async()=>({error:'Staff access required.'})}));await h.run({pause_minutes:0});assert.equal(h.errors.at(-1),'Staff access required.');assert.equal(h.saving.at(-1),false);assert.equal(h.outlets.length,0);});
test('repeated clicks while saving send only one request',async()=>{let finish,calls=0;const h=controlHandler(()=>{calls++;return new Promise(resolve=>{finish=resolve;});});const first=h.run({pause_minutes:0});await h.run({pause_minutes:30});assert.equal(calls,1);finish({ok:true,json:async()=>({outlet:{id:'badagaon-id'}})});await first;assert.equal(h.outlets.length,1);assert.equal(h.saving.at(-1),false);});
test('merchant toggle sends !outlet.is_open rather than !outletStatus.open and attaches Bearer token',async()=>{
  const source=fs.readFileSync('src/app/merchant/page.tsx','utf8');
  assert.ok(source.includes('handleUpdateOutletControls({ is_open: !outlet.is_open })'));
  assert.equal(source.includes('!outletStatus.open'),false);
  let sentHeaders;
  const h=controlHandler(async(_url,init)=>{sentHeaders=init.headers;return {ok:true,json:async()=>({outlet:{id:'badagaon-id',timings:{open:'11:00',close:'22:00'}}})};},()=>({auth:{getSession:async()=>({data:{session:{access_token:'tok-123'}}})}}));
  await h.run({timings:{open:'11:00',close:'22:00'}});
  assert.equal(sentHeaders.Authorization,'Bearer tok-123');
});
