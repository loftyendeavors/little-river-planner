import test from 'node:test';
import http from 'node:http';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, readdir, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import E from '../js/equipment.js';
import W from '../js/waterfeed.js';
import SH from './plan_shape.cjs';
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

const houseAPlan = {
  settings: { timeZone: 'America/New_York' },
  gardens: [{ id: 'house-a', name: 'House A', type: 'greenhouse' }],
  beds: [
    { id: 'ha-b1', gardenId: 'house-a', bed: 'Bed 1', active: true },
    { id: 'ha-b2', gardenId: 'house-a', bed: 'Bed 2', active: true },
  ],
};
const placeHouseA = (book, overrides = {}, uid = 'pl-ha-1') => E.placeProbe(book, {
  gateway: 'House A GW',
  channel: 'soil_moisture_ec_ch1',
  gardenId: 'house-a',
  bedId: 'ha-b2',
  spot: 'middle',
  depthIn: 6,
  startAt: '2027-03-10T08:00:00Z',
  ...overrides,
}, { plan: houseAPlan, book, uid: () => uid });

test('meter marks (#801): House A tomato example turns sensor readings into % of usable water and clamps to 0–100', () => {
  // Part 1 leaves screens read-only until part 2 updates joinPlacement in js/merge.js
  assert.equal(E.markMeter, undefined);
  assert.equal(E.markProbe, undefined);

  const p0 = placeHouseA({});
  assert.equal(p0.placed.marks, null);
  const none = E.bandsFor(p0.placed, '2027-03-16', 0.40);
  assert.equal(none.source, 'table');
  assert.equal(none.markedOn, null);
  assert.equal(none.pct(25), null);

  const s1 = E.setMark(p0.book, p0.placed.id, 'full', { reading: 27, at: '2027-03-16' }, { plan: houseAPlan });
  const oneMark = E.bandsFor(s1.placement, '2027-03-16', 0.40);
  assert.equal(oneMark.source, 'table');
  assert.equal(oneMark.markedOn, null);
  assert.equal(oneMark.pct(25), null);

  const s2 = E.setMark(s1.book, p0.placed.id, 'refill', { reading: 17, at: '2027-03-20' }, { plan: houseAPlan });
  const beforeRefill = E.bandsFor(s2.placement, '2027-03-19', 0.40);
  assert.equal(beforeRefill.source, 'table');
  assert.equal(beforeRefill.markedOn, null);
  assert.equal(beforeRefill.pct(25), null);

  const b = E.bandsFor(s2.placement, '2027-03-20', 0.40);
  assert.equal(b.source, 'meter');
  assert.equal(b.markedOn, '2027-03-20');
  assert.equal(b.full, 27);
  assert.equal(b.refill, 17);
  assert.equal(b.pct(25), 92);
  assert.equal(b.pct(18), 64);
  assert.equal(b.pct(17), 60);
  assert.equal(b.pct(27), 100);
  assert.equal(b.pct(12), 40);
  assert.equal(b.pct(35), 100);
  assert.equal(b.pct(0), 0);
  assert.equal(b.pct(null), null);
  assert.equal(b.pct(''), null);
  assert.equal(b.pct(NaN), null);
  assert.equal(b.pct(true), null);

  // p = 0.42 example from issue body: 18 -> 62.2%, 17 -> 58%
  const b42 = E.bandsFor(s2.placement, '2027-03-25', 0.42);
  assert.equal(b42.pct(18), 62.2);
  assert.equal(b42.pct(17), 58);

  // Invalid p or invalid/missing day falls back to table
  for (const badP of [0, -0.2, 1.2, NaN, undefined, null]) {
    const out = E.bandsFor(s2.placement, '2027-03-20', badP);
    assert.equal(out.source, 'table');
    assert.equal(out.pct(25), null);
  }
  for (const badDay of ['2027-02-30', '', null, undefined, {}]) {
    const out = E.bandsFor(s2.placement, badDay, 0.40);
    assert.equal(out.source, 'table');
    assert.equal(out.pct(25), null);
  }

  // Farm-day timezone boundary: 9 pm EDT on Mar 16 (01:00Z Mar 17) counts on 2027-03-16
  const tz0 = placeHouseA({}, { channel: 'soil_moisture_ec_ch2' }, 'pl-ha-tz');
  const tz1 = E.setMark(tz0.book, tz0.placed.id, 'full', { reading: 27, at: '2027-03-16T11:00:00Z' }, { plan: houseAPlan });
  const tz2 = E.setMark(tz1.book, tz0.placed.id, 'refill', { reading: 17, at: '2027-03-17T01:00:00Z' }, { plan: houseAPlan });
  const tzBands = E.bandsFor(tz2.placement, '2027-03-16', 0.40, { plan: houseAPlan });
  assert.equal(tzBands.source, 'meter');
  assert.equal(tzBands.markedOn, '2027-03-16');
  assert.equal(tzBands.pct(25), 92);
});

test('meter marks (#801): redoing a mark changes figures from that day on, never before, and keeps Undo and plan shape', () => {
  const p0 = placeHouseA({});
  const s1 = E.setMark(p0.book, p0.placed.id, 'full', { reading: 27, at: '2027-03-16' }, { plan: houseAPlan });
  const s2 = E.setMark(s1.book, p0.placed.id, 'refill', { reading: 17, at: '2027-03-20' }, { plan: houseAPlan });
  assert.deepEqual(s2.placement.marks, {
    full: { reading: 27, at: '2027-03-16' },
    refill: { reading: 17, at: '2027-03-20' },
  });
  assert.deepEqual(SH.check(s2.placement, 'lrfNext.waterFeed.probePlacements.*'), { unknown: [], wrong: [] });

  // Redo full on May 10 to 30%
  const s3 = E.setMark(s2.book, p0.placed.id, 'full', { reading: 30, at: '2027-05-10' }, { plan: houseAPlan });
  assert.deepEqual(s3.placement.marks.full, { reading: 30, at: '2027-05-10' });
  assert.deepEqual(s3.placement.marks.refill, { reading: 17, at: '2027-03-20' });
  assert.equal(s3.placement.marks.history.length, 3);
  assert.deepEqual(SH.check(s3.placement, 'lrfNext.waterFeed.probePlacements.*'), { unknown: [], wrong: [] });

  const dayBefore = E.bandsFor(s3.placement, '2027-05-09', 0.40);
  assert.equal(dayBefore.source, 'meter');
  assert.equal(dayBefore.markedOn, '2027-03-20');
  assert.equal(dayBefore.pct(25), 92);

  const onRedoDay = E.bandsFor(s3.placement, '2027-05-10', 0.40);
  assert.equal(onRedoDay.source, 'meter');
  assert.equal(onRedoDay.markedOn, '2027-05-10');
  assert.equal(onRedoDay.pct(30), 100);
  assert.equal(onRedoDay.pct(23.5), 80);

  // Redo refill on June 1 to 20%, then redo refill again the same day to 18%
  const s4 = E.setMark(s3.book, p0.placed.id, 'refill', { reading: 20, at: '2027-06-01' }, { plan: houseAPlan });
  assert.equal(E.bandsFor(s4.placement, '2027-06-01', 0.40).pct(25), 80);
  const s5 = E.setMark(s4.book, p0.placed.id, 'refill', { reading: 18, at: '2027-06-01' }, { plan: houseAPlan });
  assert.equal(E.bandsFor(s5.placement, '2027-04-15', 0.40).pct(25), 92);
  assert.equal(E.bandsFor(s5.placement, '2027-05-20', 0.40).pct(23.5), 80);
  assert.equal(E.bandsFor(s5.placement, '2027-06-01', 0.40).pct(24), 80);
  assert.equal(E.bandsFor(s5.placement, '2027-06-01', 0.40).pct(18), 60);
  assert.equal(E.bandsFor(s5.placement, '2027-06-01', 0.40).markedOn, '2027-06-01');
  assert.deepEqual(SH.check(s5.placement, 'lrfNext.waterFeed.probePlacements.*'), { unknown: [], wrong: [] });

  // Undo restores exact prior marks without mutating previous book
  assert.deepEqual(s3.undoBook.probePlacements[p0.placed.id].marks, s2.placement.marks);
  assert.equal(s2.book.probePlacements[p0.placed.id].marks.full.reading, 27);

  // Older backup placement with no marks field opens unmarked and accepts setMark
  const legacy = {
    id: 'pl-legacy',
    gateway: 'House A GW',
    gatewayId: 'house-a-gw',
    channel: 'soil_moisture_ec_ch4',
    probeId: null,
    gardenId: 'house-a',
    bedId: 'ha-b1',
    bedLabel: 'Bed 1',
    zoneId: null,
    zoneName: null,
    depthIn: 6,
    distanceTapeIn: null,
    startAt: '2027-03-10T08:00:00.000Z',
    endAt: null,
    reason: 'placed',
    priorPlacementId: null,
    note: null,
  };
  assert.equal(E.bandsFor(legacy, '2027-03-20', 0.40).source, 'table');
  const legBook = { probePlacements: { [legacy.id]: legacy } };
  const leg1 = E.setMark(legBook, legacy.id, 'full', { reading: 27, at: '2027-03-16' });
  const leg2 = E.setMark(leg1.book, legacy.id, 'refill', { reading: 17, at: '2027-03-20' });
  assert.equal(E.bandsFor(leg2.placement, '2027-03-20', 0.40).pct(25), 92);
  assert.deepEqual(SH.check(leg2.placement, 'lrfNext.waterFeed.probePlacements.*'), { unknown: [], wrong: [] });
});

test('meter marks (#801): moving a meter starts unmarked while keeping old marks on the ended placement', () => {
  const p0 = placeHouseA({});
  const s1 = E.setMark(p0.book, p0.placed.id, 'full', { reading: 27, at: '2027-03-16' }, { plan: houseAPlan });
  const s2 = E.setMark(s1.book, p0.placed.id, 'refill', { reading: 17, at: '2027-03-20' }, { plan: houseAPlan });
  const moved = E.moveProbe(s2.book, p0.placed.id, {
    bedId: 'ha-b1',
    spot: 'door',
    depthIn: 6,
    startAt: '2027-05-15T12:00:00Z',
  }, { plan: houseAPlan, book: s2.book, uid: () => 'pl-ha-2' });

  assert.equal(moved.previous.marks.full.reading, 27);
  assert.equal(moved.previous.marks.refill.reading, 17);
  assert.equal(E.bandsFor(moved.previous, '2027-04-20', 0.40).source, 'meter');
  assert.equal(E.bandsFor(moved.previous, '2027-04-20', 0.40).pct(25), 92);

  assert.equal(moved.placed.marks, null);
  assert.equal(E.bandsFor(moved.placed, '2027-05-16', 0.40).source, 'table');
  assert.equal(E.bandsFor(moved.placed, '2027-05-16', 0.40).pct(25), null);
  assert.deepEqual(SH.check(moved.previous, 'lrfNext.waterFeed.probePlacements.*'), { unknown: [], wrong: [] });
  assert.deepEqual(SH.check(moved.placed, 'lrfNext.waterFeed.probePlacements.*'), { unknown: [], wrong: [] });
});

test('meter marks (#801): refuses inverted marks, out-of-range readings, and ended placements with plain reasons', () => {
  const p0 = placeHouseA({});
  const sFull = E.setMark(p0.book, p0.placed.id, 'full', { reading: 27, at: '2027-03-16' });

  // Refill at or above full
  assert.throws(() => E.setMark(sFull.book, p0.placed.id, 'refill', { reading: 27, at: '2027-03-20' }), /lower than the full mark/i);
  assert.throws(() => E.setMark(sFull.book, p0.placed.id, 'refill', { reading: 30, at: '2027-03-20' }), /lower than the full mark/i);

  // Full at or below existing refill
  const pRefFirst = placeHouseA({}, { channel: 'soil_moisture_ec_ch2' }, 'pl-ref-first');
  const sRef = E.setMark(pRefFirst.book, pRefFirst.placed.id, 'refill', { reading: 17, at: '2027-03-16' });
  assert.throws(() => E.setMark(sRef.book, pRefFirst.placed.id, 'full', { reading: 17, at: '2027-03-20' }), /lower than the full mark/i);
  assert.throws(() => E.setMark(sRef.book, pRefFirst.placed.id, 'full', { reading: 15, at: '2027-03-20' }), /lower than the full mark/i);

  // Redo and backdate inversions
  const both = E.setMark(sFull.book, p0.placed.id, 'refill', { reading: 17, at: '2027-03-20' });
  assert.throws(() => E.setMark(both.book, p0.placed.id, 'full', { reading: 17, at: '2027-05-10' }), /lower than the full mark/i);
  const raisedRefill = E.setMark(both.book, p0.placed.id, 'refill', { reading: 20, at: '2027-05-10' });
  const raisedFull = E.setMark(raisedRefill.book, p0.placed.id, 'full', { reading: 30, at: '2027-06-01' });
  assert.throws(() => E.setMark(raisedFull.book, p0.placed.id, 'full', { reading: 19, at: '2027-04-01' }), /lower than the full mark/i);

  // Out-of-range and non-numeric readings
  for (const bad of [-0.1, -5, 100.1, 120, NaN, Infinity, null, undefined, '', true, 'abc']) {
    assert.throws(() => E.setMark(p0.book, p0.placed.id, 'full', { reading: bad, at: '2027-03-16' }), /0 and 100/);
  }
  // Exact 0 and 100 boundaries succeed
  const edgeFull = E.setMark(p0.book, p0.placed.id, 'full', { reading: 100, at: '2027-03-16' });
  const edgeBoth = E.setMark(edgeFull.book, p0.placed.id, 'refill', { reading: 0, at: '2027-03-20' });
  assert.equal(E.bandsFor(edgeBoth.placement, '2027-03-20', 0.40).pct(50), 80);

  // Ended placement (via endPlacement or moveProbe)
  const ended = E.endPlacement(p0.book, p0.placed.id, '2027-04-01T12:00:00Z');
  assert.throws(() => E.setMark(ended.book, p0.placed.id, 'full', { reading: 27, at: '2027-04-02' }), /already ended/i);
  const moved = E.moveProbe(p0.book, p0.placed.id, { bedId: 'ha-b1', startAt: '2027-04-01T12:00:00Z' }, { plan: houseAPlan, book: p0.book, uid: () => 'pl-moved-end' });
  assert.throws(() => E.setMark(moved.book, p0.placed.id, 'full', { reading: 27, at: '2027-04-02' }), /already ended/i);

  // Unknown/voided placement, bad kind, bad date, bad marks on placementRecord
  assert.throws(() => E.setMark(p0.book, 'missing-id', 'full', { reading: 27, at: '2027-03-16' }), /could not be found/i);
  assert.throws(() => E.setMark({ ...p0.book, voids: { [p0.placed.id]: true } }, p0.placed.id, 'full', { reading: 27, at: '2027-03-16' }), /could not be found/i);
  assert.throws(() => E.setMark(p0.book, p0.placed.id, 'wet', { reading: 27, at: '2027-03-16' }), /full.*refill/i);
  assert.throws(() => E.setMark(p0.book, p0.placed.id, 'full', { reading: 27, at: '2027-02-30' }), /valid calendar day/i);
  assert.throws(() => E.setMark(p0.book, p0.placed.id, 'full', { reading: 27, at: '' }), /timestamp|YYYY-MM-DD/i);
  assert.throws(() => placeHouseA({}, { channel: 'soil_moisture_ec_ch3', marks: { full: { reading: 17, at: '2027-03-16' }, refill: { reading: 27, at: '2027-03-20' } } }), /lower than the full mark/i);
  assert.throws(() => placeHouseA({}, { channel: 'soil_moisture_ec_ch3', marks: { full: { reading: 105, at: '2027-03-16' } } }), /0 and 100/);
});

test('unmarked (#801): lists active shallow meters still to mark and excludes deep meters (>= 12 in), marked, ended, future, and voided', () => {
  assert.equal(E.DEEP_METER_DEPTH_IN, 12);
  assert.equal(E.isDeepMeter({ depthIn: 12 }), true);
  assert.equal(E.isDeepMeter({ depthIn: 18 }), true);
  assert.equal(E.isDeepMeter({ depthIn: 11.9 }), false);
  assert.equal(E.isDeepMeter({ depthIn: 6 }), false);
  assert.equal(E.isDeepMeter({ depthIn: null }), false);
  assert.equal(E.isDeepMeter({}), false);

  let book = {};
  const add = (overrides, uid) => {
    const res = placeHouseA(book, overrides, uid);
    book = res.book;
    return res.placed;
  };
  const shallowDoor = add({ channel: 'soil_moisture_ec_ch1', spot: 'door', depthIn: 6 }, 'pl-shallow-door');
  const shallowUnset = add({ channel: 'soil_moisture_ec_ch2', spot: 'middle', depthIn: null }, 'pl-shallow-unset');
  const shallowNear = add({ channel: 'soil_moisture_ec_ch3', spot: 'back', depthIn: 11.9 }, 'pl-shallow-near');
  add({ channel: 'soil_ch1', spot: 'middle', depthIn: 12 }, 'pl-deep-12');
  add({ channel: 'soil_ch2', spot: 'back', depthIn: 18 }, 'pl-deep-18');
  const oneMark = add({ channel: 'soil_moisture_ec_ch4', bedId: 'ha-b1', spot: 'door', depthIn: 6 }, 'pl-one-mark');
  book = E.setMark(book, oneMark.id, 'full', { reading: 27, at: '2027-03-16' }).book;
  const markedMar20 = add({ channel: 'soil_moisture_ec_ch5', bedId: 'ha-b1', spot: 'middle', depthIn: 6 }, 'pl-marked-20');
  book = E.setMark(book, markedMar20.id, 'full', { reading: 27, at: '2027-03-16' }).book;
  book = E.setMark(book, markedMar20.id, 'refill', { reading: 17, at: '2027-03-20' }).book;
  const futureMeter = add({ channel: 'soil_moisture_ec_ch6', bedId: 'ha-b1', spot: 'back', depthIn: 6, startAt: '2027-03-25T08:00:00Z' }, 'pl-future');
  const endedMeter = add({ channel: 'soil_moisture_ec_ch7', bedId: 'ha-b1', spot: null, depthIn: 6 }, 'pl-ended');
  book = E.endPlacement(book, endedMeter.id, '2027-03-20T12:00:00Z').book;
  const voidedMeter = add({ channel: 'soil_moisture_ec_ch8', bedId: 'ha-b2', spot: null, depthIn: 6 }, 'pl-voided');
  book = { ...book, voids: { ...book.voids, [voidedMeter.id]: true } };

  // Legacy placement without marks or depthIn field
  book = {
    ...book,
    probePlacements: {
      ...book.probePlacements,
      'pl-legacy-unmarked': {
        id: 'pl-legacy-unmarked',
        gateway: 'House A GW',
        gatewayId: 'house-a-gw',
        channel: 'soil_moisture_ec_ch9',
        gardenId: 'house-a',
        bedId: 'ha-b2',
        startAt: '2027-03-10T08:00:00.000Z',
        endAt: null,
      },
    },
  };

  const idsOn = d => E.unmarked(book, d, { plan: houseAPlan }).map(p => p.id);
  // Mar 19: markedMar20 is not marked yet, endedMeter still active, futureMeter not started, deep & voided never listed
  assert.deepEqual(idsOn('2027-03-19').sort(), [
    endedMeter.id,
    markedMar20.id,
    oneMark.id,
    'pl-legacy-unmarked',
    shallowDoor.id,
    shallowNear.id,
    shallowUnset.id,
  ].sort());

  // Mar 20: markedMar20 is now marked, endedMeter ended on Mar 20
  assert.deepEqual(idsOn('2027-03-20').sort(), [
    oneMark.id,
    'pl-legacy-unmarked',
    shallowDoor.id,
    shallowNear.id,
    shallowUnset.id,
  ].sort());

  // Mar 25: futureMeter now active and unmarked
  assert.ok(idsOn('2027-03-25').includes(futureMeter.id));
  assert.ok(!idsOn('2027-03-25').includes('pl-deep-12'));
  assert.ok(!idsOn('2027-03-25').includes('pl-deep-18'));

  // Moving a marked meter makes its new placement appear on unmarked from move day on
  const moved = E.moveProbe(book, markedMar20.id, {
    bedId: 'ha-b2',
    spot: 'door',
    depthIn: 6,
    startAt: '2027-05-01T12:00:00Z',
  }, { plan: houseAPlan, book, uid: () => 'pl-moved-new' });
  const mayIds = E.unmarked(moved.book, '2027-05-01', { plan: houseAPlan }).map(p => p.id);
  assert.ok(mayIds.includes('pl-moved-new'));
  assert.ok(!mayIds.includes(markedMar20.id));

  assert.deepEqual(E.unmarked(book, '2027-02-30'), []);
  assert.deepEqual(E.unmarked(null, '2027-03-20'), []);
});


