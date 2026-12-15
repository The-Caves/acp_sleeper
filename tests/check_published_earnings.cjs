// Verify the real archive after import, before publishing (not just fixtures).
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {earningsLedger,rankingRows,formatEarnings}=require('../site/app.js');
const root=path.join(__dirname,'../site/data');
const archive=JSON.parse(fs.readFileSync(path.join(root,'archive-v15.json'),'utf8'));
assert.deepEqual(archive,JSON.parse(fs.readFileSync(path.join(root,'archive.json'),'utf8')));
assert.deepEqual(archive,JSON.parse(fs.readFileSync(path.join(root,'archive-v10.json'),'utf8')));
assert.deepEqual(archive,JSON.parse(fs.readFileSync(path.join(root,'archive-v11.json'),'utf8')));
assert.ok(archive.payouts && Object.keys(archive.payouts).length>0,'Payout schedule missing');
const expected=new Map();
for(const s of archive.seasons){
 const terms=archive.payouts[String(s.year)];if(!terms)continue;
 const teams=s.teams||[];
 const eligible=teams.filter(t=>(t.confirmed_manager_id||t.inferred_manager_id)&&(s.complete||t.games>0||(s.drafts||[]).some(d=>d.status==='complete'&&(d.picks||[]).some(p=>Number(p.roster_id)===Number(t.roster_id)))));
 const ledger=earningsLedger([s],archive.payouts);
 assert.equal([...ledger.values()].reduce((n,e)=>n+e.entries,0),eligible.length,'Missing season entries: '+s.year);
 for(const t of eligible){
  const id=t.confirmed_manager_id||t.inferred_manager_id;
  const rank=t.final_place;
  const prize=s.complete&&Number.isInteger(rank)&&teams.filter(x=>x.final_place===rank).length===1?Number(terms.prizes?.[String(rank)]||0):0;
  expected.set(id,(expected.get(id)||0)+prize-terms.buy_in);
 }
 const total=[...ledger.values()].reduce((n,e)=>n+e.amount,0);
 const pool=Object.values(terms.prizes||{}).reduce((a,b)=>a+Number(b),0);
 const paidRanks=Object.keys(terms.prizes||{}).filter(k=>terms.prizes[k]>0).map(Number);
 if(s.complete&&eligible.length===teams.length&&paidRanks.every(rank=>teams.filter(t=>t.final_place===rank).length===1))assert.equal(total,pool-eligible.length*terms.buy_in,'Season ledger does not balance: '+s.year);
 console.log(s.year+': '+eligible.length+' attributable entries, net '+formatEarnings(total));
}
const rows=rankingRows(archive.seasons,archive.managers,archive.payouts);
for(const [id,amount] of expected){
 const manager=archive.managers.find(m=>m.id===id);
 assert.ok(manager,'Missing manager '+id);
 const row=rows.find(r=>r[0]===manager.name&&r.at(-1)?.amount===amount);
 assert.ok(row,'Missing or incorrect earnings for '+manager.name);
 assert.notEqual(formatEarnings(row.at(-1).amount),'—');
}
assert.ok(expected.size>0,'No earnings calculated');
console.log('Published earnings validated for '+expected.size+' managers.');

const {finalistPositionRows}=require('../site/app.js');
const ranks=finalistPositionRows(archive.seasons);
assert.ok(ranks.expected>0,'Missing historical finalist starters');
assert.ok(ranks.ranked>0,'No historical positional ranks populated');
console.log('Published finalist positional ranks: '+ranks.ranked+'/'+ranks.expected);

for(const g of ranks.breakdown){
 for(const key of ['champAvg','runnerAvg','overallAvg']){
  const values=g.seasons.map(s=>s[key]).filter(x=>x!=null);
  if(values.length)assert.ok(Math.abs(g[key]-values.reduce((a,b)=>a+b,0)/values.length)<1e-9,'Incorrect seasonal weighting: '+g.pos);
 }
}
