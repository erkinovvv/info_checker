import test from 'node:test';
import assert from 'node:assert/strict';
import {comparePlaces} from '../web/compare.mjs';
const trip={service:'pool',now:600,eta:660,budget:1000000,currency:'UZS'};
const assessment=(current='open',atArrival='open',score=70)=>({current,atArrival,score,count:2,arrivalCount:2,reasons:[]});
const place=(id,total,extra={})=>({id,total,currency:'UZS',assessment:assessment(),...extra});
test('850000/720000: only current AND arrival open; high score cannot rescue closed A',()=>{
 const input=[place('A',850000,{assessment:assessment('closed','closed',100)}),place('B',720000)];
 const saved=structuredClone(input); const out=comparePlaces(input,trip);
 assert.equal(out[0].id,'B'); assert.equal(out[0].eligible,true);assert.equal(out[1].eligible,false);
 assert.deepEqual(input,saved);assert.notEqual(out[0],input[1]);
});
test('ETA 700: insufficient before check, eligible with b4 open, blocked with b4 closed',()=>{
 for(const [current,arrival,expected] of [['open','unknown',false],['open','open',true],['conflict','conflict',false],['conflict','open',false]]) {
  assert.equal(comparePlaces([place('B',720000,{assessment:assessment(current,arrival)})],{...trip,eta:700})[0].eligible,expected);
 }
});
test('reject every missing/invalid final price, zero budget, unknown currency; explain all failures',()=>{
 for(const total of [undefined,null,'',NaN,Infinity,-1,'720000'])assert.equal(comparePlaces([place('B',total)],trip)[0].eligible,false);
 assert.equal(comparePlaces([place('B',720000)],{...trip,budget:0})[0].eligible,false);
 assert.equal(comparePlaces([place('B',0)],{...trip,budget:0})[0].eligible,true);
 assert.equal(comparePlaces([place('B',720000,{currency:'USD'})],trip)[0].eligible,false);
 const bad=comparePlaces([place('B',null,{currency:'USD',assessment:assessment('closed','unknown')})],trip)[0];
 assert.equal(bad.reasons.length,4);
 assert.equal(comparePlaces([{id:'X'}],trip)[0].eligible,false);
});
test('sort eligible first then total, known score descending, id; deduplicate ids',()=>{
 const input=[place('D',10,{assessment:assessment('open','open',null)}),place('C',10,{assessment:assessment('open','open',20)}),place('B',10,{assessment:assessment('open','open',20)}),place('A',9),place('X',1,{assessment:assessment('closed')})];
 assert.deepEqual(comparePlaces(input,trip).map(x=>x.id),['A','B','C','D','X']);
 assert.equal(comparePlaces([input[0],input[0]],trip).length,1);
});
test('assessment and evidence never replaced by invented stars, payments or conditions',()=>{
 const p=place('B',720000,{commission:999999,conditions:null});
 assert.equal(comparePlaces([p],trip)[0].eligible,true);
 assert.equal(comparePlaces([p],{...trip,budget:null})[0].eligible,false);
});

test('unavailable ETA check is not a calculated lack of fresh evidence; closed is explicit',()=>{
 const unavailable={...assessment('open','unknown'),arrivalChecked:false};
 assert.deepEqual(comparePlaces([place('B',720000,{assessment:unavailable})],trip)[0].reasons,['Проверка к приезду недоступна.']);
 const closed=comparePlaces([place('A',850000,{assessment:assessment('closed','unknown')})],trip)[0];
 assert.match(closed.reasons[0],/закрыта сейчас/);
 assert.match(closed.reasons[1],/недостаточно согласованных данных/);
});
