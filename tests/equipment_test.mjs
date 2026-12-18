import test from 'node:test';
import http from 'node:http';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, readdir, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import E from '../js/equipment.js';
import W from '../js/waterfeed.js';
import {reader,serverFor,archiveSoil} from '../tools/equipment-reader.mjs';

const now=1800000000000, tick=now/1000-10;
const item=(value,unit,time=tick)=>({value,unit,time});
const raw={code:0,time:now/1000,data:{
  soil_moisture_ec_ch1:{soilmoisture:item('0','%'),ec:item(1450,'μS/cm',tick-1500),temperature:item(10,'℃'),ad:item(90,'')},
  soil_ch2:{soilmoisture:item(43,'%'),ec:item(50,'µS/cm')},soil_ch17:{soilmoisture:item(99,'%')},rainfall:{daily:item(1,'in')}
}};
const samples=E.unpack(raw,now);
test('channel types and units retain source times, true zero, and ignore raw AD and rain',()=>{
  assert.deepEqual(samples.map(p=>p.key),['soil_moisture_ec_ch1','soil_ch2']);
  assert.deepEqual(samples[0].readings.map(r=>[r.kind,r.value,r.unit]),[['soilmoisture',0,'%'],['ec',1.45,'mS/cm'],['temperature',50,'°F']]);
  assert.equal(Date.parse(samples[0].readings[1].at),(tick-1500)*1000);
  assert.equal(samples[1].readings.length,1);
});
test('unsupported units, missing/future timestamps, sensor sentinel and empty data remain unknown',()=>{
  const source={code:0,data:{soil_moisture_ec_ch1:{soilmoisture:item(50,'%',tick+700),ec:item(1,'ppm'),temperature:item(999,'°C')}}};
  assert.equal(E.unpack(source,now)[0].missing.length,3);
  for(const bad of [{code:1,data:{}},{code:0,data:{wind:{}}}]) assert.throws(()=>E.unpack(bad));
});
test('same reading in different snapshots is idempotent and requires the same placement or explicit correction',()=>{
  const first=E.candidates([],'Clock house',samples[0],'garden-a');
  assert.equal(first.length,3);
  assert.deepEqual(E.candidates(first,'CLOCK HOUSE',samples[0],'garden-a'),[]);
  assert.throws(()=>E.candidates(first,'Clock house',samples[0],'garden-b'));
  assert.equal(E.candidates(first,'Second gateway',samples[0],'garden-b').length,3);
  const other=structuredClone(samples[0]); other.readings[0].value=13;
  assert.throws(()=>E.candidates(first,'Clock house',other,'garden-a'));
});
test('meter values distinguish volumes from rates, legacy zones from new mappings, and protect physical run count',()=>{
  assert.deepEqual(E.station('',''),{});
  assert.deepEqual(E.station('Clock A','1'),{controller:'Clock A',station:1});
  assert.throws(()=>E.station('Clock A','')); assert.throws(()=>E.measured(-1,'L')); assert.throws(()=>E.measured(1,'GPM'));
  assert.equal(E.measured(3.785411784,'L'),1);assert.equal(E.measured(0,'US gal'),0);
  const run={id:'1',job:'single',at:'2026-10-01',entered:'2026-10-01',kind:'run',elapsed:8,status:'Completed',meter:null,rate:2,controller:'One',station:1};
  const meter={...run,id:'2',source:'Hunter flow report',meter:12}, reports={'1':run,'2':meter};
  const summary=W.runSummary(W.groups({reports},'run'));
  assert.deepEqual([summary.started,summary.minutes,summary.metered,summary.estimated],[1,8,12,null]);
  assert.ok(W.groups({reports:{...reports,'3':{...meter,id:'3',controller:'Two'}}},'run')[0].meterConflict);
});
const env={ECOWITT_APPLICATION_KEY:'synthetic-app',ECOWITT_API_KEY:'synthetic-key',ECOWITT_MAC:'00:00:00:00:00:00',ECOWITT_GATEWAY:'Trial'};
test('cloud adapter sends only to documented endpoint, returns soil-only data and enforces cooldown',async()=>{
  let url, options, calls=0;
  const capture=reader(env,async(u,o)=>{url=u;options=o;calls++;return Response.json(raw);},()=>now);
  const out=await capture();
  assert.equal(url.origin+url.pathname,'https://api.ecowitt.net/api/v3/device/real_time');assert.equal(url.searchParams.get('api_key'),env.ECOWITT_API_KEY);
  assert.equal(options.redirect,'error');assert.equal(out.gateway,'Trial');assert.deepEqual(Object.keys(out.data),['soil_moisture_ec_ch1','soil_ch2']);
  assert.doesNotMatch(JSON.stringify(out),/synthetic|rainfall|ad"/);
  await assert.rejects(capture(),/Wait/);assert.equal(calls,1);
});
test('provider errors, invalid credentials and network failures leave secrets out of error text',async()=>{
  await assert.rejects(reader({},()=>{throw Error('should not fetch');})(),/Set the Ecowitt/);
  await assert.rejects(reader(env,()=>{throw Error(env.ECOWITT_API_KEY);})(),/Could not read Ecowitt/);
  await assert.rejects(reader(env,()=>Response.json({code:40012,msg:env.ECOWITT_API_KEY}))(),/did not return/);
  let when=now,calls=0;const limited=reader(env,()=>{calls++;return new Response('',{status:429});},()=>when);
  await assert.rejects(limited(),/limited/);when+=3000;await assert.rejects(limited(),/Wait/);assert.equal(calls,1);
});
test('daily archive round trips partial updates once, preserves both times, and leaves corrupt source in place',async()=>{
  const folder=await mkdtemp(join(tmpdir(),'soil-day-'));
  try {
    const snap={...raw,gateway:'Trial'};
    for(const v of [snap,snap]) await archiveSoil(folder,v,new Date(now));
    const change=structuredClone(snap);change.data.soil_moisture_ec_ch1.soilmoisture=item(6,'%',tick+1);
    await archiveSoil(folder,change,new Date(now));
    const [name]=await readdir(folder), file=join(folder,name), day=JSON.parse(await readFile(file,'utf8'));
    assert.equal(day.snapshots.length,2);const channel=E.readFile(day,now)[0], row=E.dayRecord([],'Trial',channel,'garden-a');
    assert.deepEqual(row.summary.soilmoisture,[0,6,6,tick+1,2]);
    assert.equal(row.summary.ec[4],1);assert.equal(channel.readings.length,3);
    assert.throws(()=>E.dayRecord([row],'Trial',channel,'garden-a'),/already saved/);
    const {writeFile}=await import('node:fs/promises');await writeFile(file,'bad');await assert.rejects(archiveSoil(folder,snap,new Date(now)),/left in place/);assert.equal(await readFile(file,'utf8'),'bad');
  } finally {await rm(folder,{recursive:true});}
});
test('loopback reader requires the local origin, fixed host, JSON and explicit POST',async()=>{
  let reads=0;const host='127.0.0.1:8741', server=serverFor('<title>Planner</title>',async()=>{reads++;return {code:0};});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const port=server.address().port;
  const send=(path,method,headers)=>new Promise((resolve,reject)=>{
    const req=http.request({hostname:'127.0.0.1',port,path,method,headers},res=>{res.resume();resolve(res.statusCode);});
    req.on('error',reject);req.end();
  });
  try {
    const headers={host,origin:'http://'+host,'content-type':'application/json','x-lrf-reader':'1'};
    assert.equal(await send('/','GET',{host}),200);
    for(const patch of [{origin:'https://example.invalid'},{host:'elsewhere.invalid'},{'x-lrf-reader':'0'}]) assert.equal(await send('/equipment-api/soil','POST',{...headers,...patch}),403);
    assert.equal(await send('/equipment-api/soil','GET',headers),403);
    assert.equal(await send('/equipment-api/soil','POST',headers),200);assert.equal(reads,1);
  } finally {await new Promise(resolve=>server.close(resolve));}
});
test('offline duplicate station and start under different zones hold all volume until the extra run is taken back',()=>{
  const r={id:'a',job:'one',zoneId:'z1',gardenId:'g1',kind:'run',status:'Completed',elapsed:5,meter:8,at:'2026-11-21T10:00:00Z',entered:'2026-11-21',controller:'East',station:1};
  const b={...r,id:'b',job:'two',zoneId:'z2',gardenId:'g2'};
  const reports={a:r,b};const both=W.runSummary(W.groups({reports},'run'));
  assert.deepEqual([both.minutes,both.metered,both.reviews.length],[0,null,2]);
  assert.equal(W.runSummary(W.groups({reports,cancelled:{two:true}},'run')).metered,8);
  assert.equal(W.sameRunEvidence(r,{...r,station:2}),false);
});

test('readings arriving around farm midnight extend the correct farm day',async()=>{
  const folder=await mkdtemp(join(tmpdir(),'soil-midnight-'));
  const seconds=value=>Date.parse(value)/1000;
  const sample=(m,v)=>({code:0,gateway:'Trial',data:{soil_ch1:{soilmoisture:item(v,'%',seconds(m))}}});
  try {
    await archiveSoil(folder,sample('2026-11-21T00:15Z',48),new Date('2026-11-21T00:16Z'));
    await archiveSoil(folder,sample('2026-11-21T04:59Z',87),new Date('2026-11-21T05:02Z'));
    await archiveSoil(folder,sample('2026-11-21T05:15Z',49),new Date('2026-11-21T05:16Z'));
    const names=(await readdir(folder)).sort();
    assert.deepEqual(names,['trial-2026-11-20.json','trial-2026-11-21.json']);
    const daily=E.readFile(JSON.parse(await readFile(join(folder,names[0]))),now)[0].day;
    assert.equal(daily.timeZone,'America/New_York');
    assert.deepEqual(daily.summary.soilmoisture,[48,87,87,seconds('2026-11-21T04:59Z'),2]);
  } finally {await rm(folder,{recursive:true});}
});

test('pairLabWithProbe matches probe EC readings across #306 placements, moves, conflicts, and unplaced fallbacks',()=>{
  const book={
    soil:{
      rBefore:{id:'r-before',gardenId:'g1',gateway:'Main GH',channel:'soil_moisture_ec_ch1',kind:'ec',value:1.95,unit:'mS/cm',at:'2027-07-10T09:00:00Z'},
      rAfter:{id:'r-after',gardenId:'g1',gateway:'Main GH',channel:'soil_moisture_ec_ch1',kind:'ec',value:2.55,unit:'mS/cm',at:'2027-07-10T15:00:00Z'},
      rUnplaced:{id:'r-unplaced',gardenId:'g2',gateway:'East',channel:'soil_moisture_ec_ch2',kind:'ec',value:2.4,unit:'mS/cm',at:'2027-07-10T12:00:00Z'},
      rConflict:{id:'r-conflict',gardenId:'g1',gateway:'Main GH',channel:'soil_moisture_ec_ch3',kind:'ec',value:3.1,unit:'mS/cm',at:'2027-07-10T12:00:00Z'},
    },
    soilDays:{
      dFallback:{id:'d-fallback',gardenId:'g3',gateway:'North',channel:'soil_moisture_ec_ch4',date:'2027-07-10',summary:{ec:[2.1,2.5,2.35,Date.parse('2027-07-10T18:00:00Z')/1000,6]}},
    },
    probePlacements:{
      pBedA:{id:'pl-1',gateway:'Main GH',gatewayId:'main-gh',channel:'soil_moisture_ec_ch1',gardenId:'g1',bedId:'bed-a',zoneId:'z1',startAt:'2027-07-01T00:00:00Z',endAt:'2027-07-10T12:00:00Z'},
      pBedB:{id:'pl-2',gateway:'Main GH',gatewayId:'main-gh',channel:'soil_moisture_ec_ch1',gardenId:'g1',bedId:'bed-b',zoneId:'z2',startAt:'2027-07-10T12:00:00Z',endAt:null},
      pOverlap1:{id:'ov-1',gateway:'Main GH',channel:'soil_moisture_ec_ch3',gardenId:'g1',bedId:'bed-a',startAt:'2027-07-01T00:00:00Z',endAt:null},
      pOverlap2:{id:'ov-2',gateway:'Main GH',channel:'soil_moisture_ec_ch3',gardenId:'g1',bedId:'bed-b',startAt:'2027-07-05T00:00:00Z',endAt:null},
    },
  };
  const pairA=E.pairLabWithProbe(book,{id:'lab-a',gardenId:'g1',bedIds:['bed-a'],date:'2027-07-10',solubleSalts:2.0});
  assert.equal(pairA.readingId,'r-before');
  assert.equal(pairA.bedId,'bed-a');
  assert.equal(pairA.delta,-0.05);
  const pairB=E.pairLabWithProbe(book,{id:'lab-b',gardenId:'g1',bedIds:['bed-b'],date:'2027-07-10',solubleSalts:2.4});
  assert.equal(pairB.readingId,'r-after');
  assert.equal(pairB.zoneId,'z2');
  // Overlap rejects ch3 even for bed-a or whole-house
  assert.equal(E.pairLabWithProbe(book,{id:'lab-ov',gardenId:'g1',bedIds:[],date:'2027-07-10'}).readingId,'r-before');
  // Unplaced reading allowed for whole-house g2, never guessed for bed-specific g2 sample
  assert.equal(E.pairLabWithProbe(book,{id:'lab-g2-house',gardenId:'g2',bedIds:[],date:'2027-07-10'}).scope,'garden');
  assert.equal(E.pairLabWithProbe(book,{id:'lab-g2-bed',gardenId:'g2',bedIds:['bed-g2-1'],date:'2027-07-10'}),null);
  // Daily summary fallback
  const pairDay=E.pairLabWithProbe(book,{id:'lab-g3',gardenId:'g3',bedIds:[],date:'2027-07-10',solubleSalts:2.2});
  assert.equal(pairDay.source,'soilDays');
  assert.equal(pairDay.ec,2.35);
  // Gateway name on reading matches placement carrying a distinct gatewayId
  const macBook={
    soil:{
      rMac:{id:'r-mac',gardenId:'g1',gateway:'Main GH',channel:'soil_moisture_ec_ch1',kind:'ec',value:2.3,unit:'mS/cm',at:'2027-07-10T10:00:00Z'},
    },
    probePlacements:{
      pMac:{id:'pl-mac',gateway:'Main GH',gatewayId:'mac-main-gh',channel:'soil_moisture_ec_ch1',gardenId:'g1',bedId:'bed-mac',startAt:'2027-07-01T00:00:00Z',endAt:null},
    },
  };
  const pairMac=E.pairLabWithProbe(macBook,{id:'lab-mac',gardenId:'g1',bedIds:['bed-mac'],date:'2027-07-10'});
  assert.equal(pairMac.readingId,'r-mac');
  assert.equal(pairMac.bedId,'bed-mac');
  // Unreadable calendar date (Feb 30) must never roll into March and match a probe reading
  assert.equal(E.pairLabWithProbe(book,{id:'lab-bad-date',gardenId:'g1',bedIds:[],date:'2027-02-30'}),null);
  // Unified labTests: soil pairs with probe delta, non-soil returns null, multi-method or uS/cm leaves labSolubleSalts null
  const soilUnified=E.pairLabWithProbe(macBook,{
    id:'lt-soil',kind:'soil',gardenId:'g1',bedIds:['bed-mac'],date:'2027-07-10',
    readings:[{analyte:'Soluble salts',value:'1.4',unit:'mmhos/cm',method:'SME'},{analyte:'pH',value:'7.2',unit:'',method:''}],
  });
  assert.equal(soilUnified.readingId,'r-mac');
  assert.equal(soilUnified.labSolubleSalts,1.4);
  assert.ok(Math.abs(soilUnified.delta-0.9)<1e-9);
  assert.equal(E.pairLabWithProbe(macBook,{id:'lt-tissue',kind:'tissue',gardenId:'g1',bedIds:['bed-mac'],date:'2027-07-10',readings:[{analyte:'Soluble salts',value:'1.4',unit:'mmhos/cm',method:''}]}),null);
  assert.equal(E.pairLabWithProbe(macBook,{id:'lt-sap',kind:'sap',gardenId:'g1',bedIds:['bed-mac'],date:'2027-07-10',readings:[{analyte:'Soluble salts',value:'1.4',unit:'mmhos/cm',method:''}]}),null);
  assert.equal(E.pairLabWithProbe(macBook,{id:'lt-water',kind:'water',gardenId:'g1',bedIds:['bed-mac'],date:'2027-07-10',readings:[{analyte:'Soluble salts',value:'1.4',unit:'mmhos/cm',method:''}]}),null);
  const multiMethodPair=E.pairLabWithProbe(macBook,{
    id:'lt-multi',kind:'soil',gardenId:'g1',bedIds:['bed-mac'],date:'2027-07-10',
    readings:[{analyte:'Soluble salts',value:'1.4',unit:'mmhos/cm',method:'SME'},{analyte:'Soluble salts',value:'0.7',unit:'mmhos/cm',method:'1:2'}],
  });
  assert.equal(multiMethodPair.readingId,'r-mac');
  assert.equal(multiMethodPair.labSolubleSalts,null);
  assert.equal(multiMethodPair.delta,null);
  const usPair=E.pairLabWithProbe(macBook,{
    id:'lt-us',kind:'soil',gardenId:'g1',bedIds:['bed-mac'],date:'2027-07-10',
    readings:[{analyte:'Soluble salts',value:'1400',unit:'uS/cm',method:'SME'}],
  });
  assert.equal(usPair.labSolubleSalts,null);
  assert.equal(usPair.delta,null);
});

test('probeSeriesForPlanting respects #306 placements and matchProbeToChecks keeps probe faint before 3 checks with no verdict',()=>{
  const plan={
    settings:{timeZone:'America/New_York'},
    gardens:[{id:'gh-b',name:'House B',type:'greenhouse'}],
    beds:[{id:'bed-1',gardenId:'gh-b'},{id:'bed-2',gardenId:'gh-b'}],
    plantings:[{id:'p-1',bedId:'bed-1',cropId:'cucumber'},{id:'p-2',bedId:'bed-2',cropId:'pepper'}],
  };
  const book={
    soil:{
      s1:{id:'s1',gardenId:'gh-b',gateway:'House GW',channel:'soil_moisture_ec_ch1',kind:'ec',value:2.6,unit:'mS/cm',at:'2027-05-01T14:00:00Z'},
      s2:{id:'s2',gardenId:'gh-b',gateway:'House GW',channel:'soil_moisture_ec_ch1',kind:'ec',value:2.7,unit:'mS/cm',at:'2027-05-05T14:00:00Z'},
      sOtherBed:{id:'s-other',gardenId:'gh-b',gateway:'House GW',channel:'soil_moisture_ec_ch1',kind:'ec',value:3.8,unit:'mS/cm',at:'2027-05-12T14:00:00Z'},
      sConflict:{id:'s-conf',gardenId:'gh-b',gateway:'House GW',channel:'soil_moisture_ec_ch2',kind:'ec',value:4.1,unit:'mS/cm',at:'2027-05-05T14:00:00Z'},
      sUnplacedBefore:{id:'s-early',gardenId:'gh-b',gateway:'House GW',channel:'soil_moisture_ec_ch1',kind:'ec',value:1.9,unit:'mS/cm',at:'2027-04-20T14:00:00Z'},
    },
    soilDays:{
      d3:{id:'d3',gardenId:'gh-b',gateway:'House GW',channel:'soil_moisture_ec_ch1',date:'2027-05-08',timeZone:'America/New_York',summary:{ec:[2.5,2.9,2.8,Date.parse('2027-05-08T18:00:00Z')/1000,4]}},
    },
    probePlacements:{
      pl1:{id:'pl1',gateway:'House GW',channel:'soil_moisture_ec_ch1',gardenId:'gh-b',bedId:'bed-1',startAt:'2027-05-01T00:00:00Z',endAt:'2027-05-10T00:00:00Z'},
      pl2:{id:'pl2',gateway:'House GW',channel:'soil_moisture_ec_ch1',gardenId:'gh-b',bedId:'bed-2',startAt:'2027-05-10T00:00:00Z',endAt:null},
      ovA:{id:'ova',gateway:'House GW',channel:'soil_moisture_ec_ch2',gardenId:'gh-b',bedId:'bed-1',startAt:'2027-05-01T00:00:00Z',endAt:null},
      ovB:{id:'ovb',gateway:'House GW',channel:'soil_moisture_ec_ch2',gardenId:'gh-b',bedId:'bed-2',startAt:'2027-05-03T00:00:00Z',endAt:null},
    },
  };
  const seriesBed1=E.probeSeriesForPlanting(book,plan.plantings[0],plan);
  assert.deepEqual(seriesBed1.map(x=>x.readingId),['s1','s2','d3']);
  assert.equal(seriesBed1[0].day,'2027-05-01');
  const checksZero=[];
  const m0=E.matchProbeToChecks(book,plan.plantings[0],checksZero,plan);
  assert.equal(m0.matchedCount,0);
  assert.equal(m0.calibrated,false);
  assert.equal(m0.faint,true);
  assert.equal(m0.verdict,null);
  const checksTwo=[
    {id:'c1',plantingId:'p-1',date:'2027-05-01',method:'drain',ec:2.5},
    {id:'c2',plantingId:'p-1',date:'2027-05-05',method:'drain',ec:2.7},
  ];
  const m2=E.matchProbeToChecks(book,plan.plantings[0],checksTwo,plan);
  assert.equal(m2.matchedCount,2);
  assert.equal(m2.needed,1);
  assert.equal(m2.calibrated,false);
  assert.equal(m2.faint,true);
  assert.equal(m2.verdict,null);
  const checksThree=[...checksTwo,{id:'c3',plantingId:'p-1',date:'2027-05-08',method:'drain',ec:2.9}];
  const m3=E.matchProbeToChecks(book,plan.plantings[0],checksThree,plan);
  assert.equal(m3.matchedCount,3);
  assert.equal(m3.needed,0);
  assert.equal(m3.calibrated,true);
  assert.equal(m3.faint,false);
  assert.equal(m3.verdict,null);
});

test('probeSeriesForPlanting skips and reports rows without a valid gateway, and blank maxHours keeps the default window',()=>{
  const plan={
    settings:{timeZone:'America/New_York'},
    gardens:[{id:'gh-b',name:'House B',type:'greenhouse'},{id:'gh-c',name:'House C',type:'greenhouse'}],
    beds:[{id:'bed-1',gardenId:'gh-b'},{id:'bed-c1',gardenId:'gh-c'}],
    plantings:[{id:'p-1',bedId:'bed-1',cropId:'cucumber'}],
  };
  const book={
    soil:{
      s1:{id:'s1',gardenId:'gh-b',gateway:'House GW',channel:'soil_moisture_ec_ch1',kind:'ec',value:2.6,unit:'mS/cm',at:'2027-05-01T14:00:00Z'},
      sNoGw:{id:'s-nogw',gardenId:'gh-b',gateway:'',channel:'soil_moisture_ec_ch1',kind:'ec',value:2.2,unit:'mS/cm',at:'2027-05-02T14:00:00Z'},
      sNoGwSameDay:{id:'s-nogw-day',gardenId:'gh-b',gateway:'   ',channel:'soil_moisture_ec_ch1',kind:'ec',value:2.3,unit:'mS/cm',at:'2027-05-08T14:00:00Z'},
      sBadGw:{id:'s-badgw',gardenId:'gh-b',gateway:'00:11:22:33:44:55',channel:'soil_moisture_ec_ch1',kind:'ec',value:2.4,unit:'mS/cm',at:'2027-05-03T14:00:00Z'},
      sOtherGarden:{id:'s-other-nogw',gardenId:'gh-c',gateway:'',channel:'soil_moisture_ec_ch1',kind:'ec',value:1.8,unit:'mS/cm',at:'2027-05-02T14:00:00Z'},
    },
    soilDays:{
      d3:{id:'d3',gardenId:'gh-b',gateway:'House GW',channel:'soil_moisture_ec_ch1',date:'2027-05-08',timeZone:'America/New_York',summary:{ec:[2.5,2.9,2.8,Date.parse('2027-05-08T18:00:00Z')/1000,4]}},
      dNoGw:{id:'d-nogw',gardenId:'gh-b',gateway:'',channel:'soil_moisture_ec_ch1',date:'2027-05-04',timeZone:'America/New_York',summary:{ec:[2.0,2.2,2.1,Date.parse('2027-05-04T18:00:00Z')/1000,2]}},
    },
    probePlacements:{
      pl1:{id:'pl1',gateway:'House GW',channel:'soil_moisture_ec_ch1',gardenId:'gh-b',bedId:'bed-1',startAt:'2027-05-01T00:00:00Z',endAt:null},
    },
  };
  const collected=[];
  const series=E.probeSeriesForPlanting(book,plan.plantings[0],plan,{skipped:collected});
  assert.deepEqual(series.map(x=>x.readingId),['s1','d3']);
  assert.deepEqual(series.skipped,collected);
  assert.deepEqual(series.skipped,[
    {source:'soil',readingId:'s-nogw',day:'2027-05-02',reason:'missing-gateway'},
    {source:'soil',readingId:'s-nogw-day',day:'2027-05-08',reason:'missing-gateway'},
    {source:'soil',readingId:'s-badgw',day:'2027-05-03',reason:'invalid-gateway'},
    {source:'soilDays',readingId:'d-nogw',day:'2027-05-04',reason:'missing-gateway'},
  ]);
  const checkNextDay=[{id:'c1',plantingId:'p-1',date:'2027-05-02',method:'drain',ec:2.5}];
  const matchedBlank=E.matchProbeToChecks(book,plan.plantings[0],checkNextDay,plan,{maxHours:''});
  assert.equal(matchedBlank.matchedCount,1);
  assert.equal(matchedBlank.matched[0].readingId,'s1');
  assert.equal(matchedBlank.skipped.length,4);
  const matchedZero=E.matchProbeToChecks(book,plan.plantings[0],checkNextDay,plan,{maxHours:0});
  assert.equal(matchedZero.matchedCount,0);
  const labNextDay={id:'lab-1',gardenId:'gh-b',bedIds:['bed-1'],date:'2027-05-02',solubleSalts:2.5};
  assert.equal(E.pairLabWithProbe(book,labNextDay,{maxHours:''})?.readingId,'s1');
  assert.equal(E.pairLabWithProbe(book,labNextDay,{maxHours:null})?.readingId,'s1');
  assert.equal(E.pairLabWithProbe(book,labNextDay,{maxHours:0}),null);
});

test('probeSeriesForPlanting carries placement spot and steppedOut on soil and soilDays readings',()=>{
  const plan={
    settings:{timeZone:'America/New_York'},
    gardens:[{id:'gh-a',name:'House A',type:'greenhouse'}],
    beds:[{id:'bed-3',gardenId:'gh-a'}],
    plantings:[{id:'p-3',bedId:'bed-3',cropId:'tomato'}],
  };
  const step={since:'2027-06-28',why:'Felt moist where the meter read under its dry line'};
  const book={
    soil:{
      s1:{id:'s1',gardenId:'gh-a',gateway:'House GW',channel:'soil_moisture_ec_ch1',kind:'ec',value:2.1,unit:'mS/cm',at:'2027-06-28T14:00:00Z'},
    },
    soilDays:{
      d1:{id:'d1',gardenId:'gh-a',gateway:'House GW',channel:'soil_moisture_ec_ch1',date:'2027-06-29',timeZone:'America/New_York',summary:{ec:[2.0,2.3,2.2,Date.parse('2027-06-29T18:00:00Z')/1000,4]}},
    },
    probePlacements:{
      pl1:{id:'pl1',gateway:'House GW',channel:'soil_moisture_ec_ch1',gardenId:'gh-a',bedId:'bed-3',spot:'middle',steppedOut:step,startAt:'2027-05-01T00:00:00Z',endAt:null},
    },
  };
  const series=E.probeSeriesForPlanting(book,plan.plantings[0],plan);
  assert.equal(series.length,2);
  assert.equal(series[0].spot,'middle');
  assert.deepEqual(series[0].steppedOut,step);
  assert.equal(series[1].spot,'middle');
  assert.deepEqual(series[1].steppedOut,step);
});

