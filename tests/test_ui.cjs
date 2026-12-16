const {test}=require('node:test'),assert=require('node:assert/strict');
const {gradeInfo,compareValues,displayPos,summarize}=require('../site/app.js');
test('coverage and pooled hit rate',()=>{const pick=(hit,grade_score=82,round=2)=>({position:'RB',hit,grade_score,round});const a=[{picks:[pick(true),pick(false)]},{picks:[pick(true),pick(true),{position:'RB'}]}];const g=gradeInfo(a);assert.equal(g.hit,.75);assert.equal(g.coverage,.8);assert.equal(g.score,82);assert.equal(gradeInfo([{picks:[pick(true),{position:'RB'}]}]).score,null);});
test('nulls sort last in both directions',()=>{assert.equal(compareValues(null,2,-1),1);assert.equal(compareValues(null,2,1),1);assert.equal(compareValues(10,2,1),8);});
test('display positions preserve other category',()=>{assert.equal(displayPos('QB'),'QB');assert.equal(displayPos('K'),'Other');assert.equal(displayPos('WR/CB'),'Other');assert.equal(displayPos(null),null);});
test('concise strategy columns and unknown finish',()=>{const rows=[{slot:1,s:{complete:true},t:{final_place:2,playoffs:true,games:2,points:200,wins:1,ties:0}},{slot:1,s:{complete:true},t:{final_place:null,playoffs:false,games:2,points:180,wins:0,ties:0}}];assert.deepEqual(summarize(rows,r=>r.slot),[[1,'2.0','95.0','25.0%','50.0%','0.0%',0,1,0,1]]);});

const {championshipRows}=require('../site/app.js');
test('overview uses all completed champions, their actual first selection and original draft slot',()=>{
 const s={year:2025,complete:true,teams:[{roster_id:8,final_place:1,points:1540,games:14,inferred_manager_id:'old',snapshot_owner_id:'new'}],drafts:[{type:'snake',status:'complete',slots:{3:8},picks:[{roster_id:8,pick:22,position:'RB'},{roster_id:8,pick:3,position:'WR'},{roster_id:1,pick:1,position:'QB'}]}]};
 assert.deepEqual(championshipRows([s,{year:2026,complete:false}],x=>x),[[2026,'Pending',null,null,null],[2025,'old','110.0',3,'WR']]);
});
test('overview does not falsely credit unresolved ownership or ambiguous champions',()=>{
 const s={year:2024,complete:true,teams:[{roster_id:4,final_place:1,games:0,draft_manager_id:'old',snapshot_owner_id:'new'}],drafts:[]};
 assert.deepEqual(championshipRows([s],x=>x),[[2024,'Roster 4 (unverified)',null,null,null]]);
 s.teams.push({roster_id:6,final_place:1});assert.deepEqual(championshipRows([s]),[[2024,'Unverified',null,null,null]]);
});

const {positionOrder,sortCell}=require('../site/app.js');
test('last position group is first occurrence order, not last selection',()=>{const r={picks:['RB','WR','QB','WR','TE','RB'].map((position,i)=>({position,pick:i+1}))};assert.equal(positionOrder(r),'RB');assert.equal(positionOrder(r,true),'TE');assert.equal(positionOrder({picks:r.picks.slice(0,3)},true),null);});
test('numeric sort with percent and letter grades',()=>{assert.equal(sortCell('12.5%'),12.5);assert.ok(sortCell('A-')>sortCell('B+'));assert.equal(sortCell('—'),null);});

const {pickGradeDetails}=require('../site/app.js');
test('late failures are discounted in overall draft grades',()=>{const g=gradeInfo([{picks:[{position:'RB',grade_score:100,hit:true,round:1},{position:'WR',grade_score:45,hit:false,round:19}]}]);assert.ok(g.score>94);assert.equal(g.hit,.5);});
test('pick details expose actual production, expected value and miss',()=>{const text=pickGradeDetails({grade:'F',grade_score:45,grade_version:3,hit:false,points:0,replacement_value:100,value:0,expected_value:20,return_ratio:0,redraft_rank:200,expected_rank:228,low_output:true,minimum_value:20});assert.match(text,/automatic F/);assert.match(text,/Expected utility: 20.0/);});

const {rankingRows}=require('../site/app.js');
test('rankings respect season, ownership and current status',()=>{
 const managers=[{id:'a',name:'A',active:true},{id:'b',name:'B',active:false},{id:'c',name:'C',active:false}];
 const s={complete:true,games:[{manager_id:'a',result:'W',points:120},{manager_id:'b',result:'L',points:100}],teams:[{inferred_manager_id:'a',final_place:1},{confirmed_manager_id:'b',final_place:3},{snapshot_owner_id:'c',final_place:2}]};
 const rows=rankingRows([s],managers);assert.deepEqual(rows,[['A','Active',1,1,0,0,'100.0%','120.00','120.0',1,0,0,1,'1.0',null],['B','Inactive',1,0,1,0,'0.0%','100.00','100.0',0,0,1,1,'3.0',null]]);
 assert.deepEqual(rankingRows([{...s,complete:false}],managers)[0].slice(-6),[null,null,null,null,'—',null]);
});

const {earningsLedger,formatEarnings}=require('../site/app.js');
test('net earnings use yearly payout, subtract every attributed entry and include ongoing buy-in',()=>{
 const schedules={2022:{buy_in:20,prizes:{1:165,2:55,3:20}},2025:{buy_in:30,prizes:{1:230,2:130,3:0}},2026:{buy_in:30,prizes:{1:230,2:130,3:0}}};
 const seasons=[
  {year:2022,complete:true,teams:[{confirmed_manager_id:'a',final_place:1},{confirmed_manager_id:'b',final_place:3},{inferred_manager_id:'c',final_place:4}]},
  {year:2025,complete:true,teams:[{confirmed_manager_id:'a',final_place:2},{confirmed_manager_id:'b',final_place:3},{confirmed_manager_id:'c',final_place:1}]},
  {year:2026,complete:false,teams:[{inferred_manager_id:'a',games:14},{snapshot_owner_id:'b',games:14}]}
 ];
 const l=earningsLedger(seasons,schedules);assert.equal(l.get('a').amount,215);assert.equal(l.get('a').pending,1);assert.equal(l.get('a').buyIns,80);assert.equal(l.get('b').amount,-30);assert.equal(l.get('c').amount,180);
 assert.equal(earningsLedger([seasons[0]],schedules).get('a').amount,145);
 assert.equal(formatEarnings(145),'+$145');assert.equal(formatEarnings(-30),'−$30');assert.equal(formatEarnings(0),'$0');
 assert.equal(sortCell(l.get('a')),215);assert.equal(sortCell(l.get('b')),-30);
});
test('unknown payout and ownership are not fabricated',()=>{
 const terms={2022:{buy_in:20,prizes:{1:165,2:55,3:20}}};
 const s={year:2022,complete:true,teams:[{confirmed_manager_id:'a',final_place:1},{confirmed_manager_id:'b',final_place:1},{inferred_manager_id:'c',final_place:null},{snapshot_owner_id:'d',final_place:2}]};
 const l=earningsLedger([s],terms);assert.equal(l.get('a').amount,-20);assert.equal(l.get('a').unsettled,1);assert.equal(l.get('c').unsettled,1);assert.equal(l.has('d'),false);
});

const {seasonDraftOrder,ordinal,displayEarnings}=require('../site/app.js');
test('homepage draft order uses original slot, actual roster picks, and completed placement',()=>{
 const s={complete:true,teams:[{roster_id:3,inferred_manager_id:'a',final_place:2,points:1400,games:14},{roster_id:1,inferred_manager_id:'b',final_place:1,points:1680,games:14},{roster_id:9,games:0}],drafts:[{status:'complete',type:'snake',slots:{2:3,1:1},picks:[{roster_id:3,pick:22,position:'TE'},{roster_id:3,pick:2,position:'RB'},{roster_id:1,pick:1,position:'QB'}]}]};
 const rows=seasonDraftOrder(s,x=>x);assert.deepEqual(rows.map(r=>[r.slot,r.manager,r.finish,r.position,r.ppg]),[[1,'b',1,'QB',120],[2,'a',2,'RB',100],[null,'Roster 9',null,null,null]]);
 assert.equal(seasonDraftOrder({...s,complete:false},x=>x)[0].finish,null);
 assert.equal(ordinal(11),'11th');assert.equal(ordinal(2),'2nd');
});
test('earnings display has no signs but sort remains signed',()=>{assert.equal(displayEarnings(-140),'$140');assert.equal(displayEarnings(140),'$140');assert.equal(displayEarnings(0),'$0');assert.equal(sortCell({amount:-140}),-140);});

const {rosterSlotLabel,seasonJumpVisible}=require('../site/app.js');
test('superflex label fits roster badge without changing position',()=>{
 for(const value of ['SUPER_FLEX','Superflex','SUPER-FLEX','SUPER FLEX'])assert.equal(rosterSlotLabel(value),'SFLEX');
 assert.equal(rosterSlotLabel('QB'),'QB');assert.equal(rosterSlotLabel('FLEX'),'FLEX');
});
test('floating season picker appears only after top year controls scroll past viewport',()=>{
 assert.equal(seasonJumpVisible(100),false);assert.equal(seasonJumpVisible(0),true);assert.equal(seasonJumpVisible(-25),true);assert.equal(seasonJumpVisible(NaN),false);
});

test('rankings count distinct seasons and average only known completed finishes',()=>{
 const m=[{id:'a',name:'A',active:true},{id:'b',name:'B',active:false}];
 const season=(year,complete,finish)=>({year,complete,games:[{manager_id:'a',result:'W',points:120},{manager_id:'a',result:'L',points:100}],teams:[{roster_id:1,inferred_manager_id:'a',games:2,final_place:finish}]});
 const seasons=[season(2022,true,1),season(2023,true,4),season(2024,true,7),season(2025,true,null),season(2026,false,null)];
 const row=rankingRows(seasons,m)[0];
 assert.equal(row[2],5);assert.equal(row[3],5);assert.equal(row[4],5);assert.equal(row[7],'1100.00');assert.equal(row[8],'110.0');assert.equal(row[13],'4.0');
 assert.equal(rankingRows([seasons[1]],m)[0][2],1);assert.equal(rankingRows([seasons[1]],m)[0][13],'4.0');
 assert.equal(rankingRows([seasons[4]],m)[0][13],'—');
 assert.equal(rankingRows([{year:2026,complete:false,games:[{manager_id:'b',result:'W',points:90}],teams:[]}],m)[0][2],1);
 assert.equal(sortCell(row[13]),4);
});

const {playerRankingRows}=require('../site/app.js');
test('player rankings count actual finalist starters only, by ID and completed season',()=>{
 const p=(id,name,position='RB')=>({id,name,position});
 const t=(place,starters,bench=[])=>({final_place:place,final_lineup:{starters,bench}});
 const seasons=[
 {id:'a',year:2024,complete:true,teams:[t(1,[p('1','One'),p('1','One'),p('0','Empty')],[p('3','Bench')]),t(2,[p('2','Two')])]},
 {id:'b',year:2025,complete:true,teams:[t(1,[p('2','Two')]),t(2,[p('1','One'),p('4','One','WR')])]},
 {id:'c',year:2026,complete:false,teams:[t(1,[p('3','Bench')]),t(2,[p('2','Two')])]}
 ];
 const r=playerRankingRows(seasons);
 assert.deepEqual(r.rows,[['One','RB',1,1,2],['Two','RB',1,1,2],['One','WR',0,1,1]]);
 assert.equal(r.available,4);assert.equal(r.expected,4);
 assert.equal(playerRankingRows([seasons[0],seasons[0]]).rows[0][2],1);
 assert.equal(playerRankingRows([seasons[1]]).rows[0][0],'Two');
 assert.deepEqual(playerRankingRows([seasons[2]]).rows,[]);
});
test('missing or ambiguous finalist lineup is not counted',()=>{
 const result=playerRankingRows([{year:2025,complete:true,teams:[{final_place:1,final_lineup:{starters:[{id:'1',name:'A'}]}},{final_place:2},{final_place:2}]}]);
 assert.deepEqual(result.rows,[['A','—',1,0,1]]);
 assert.equal(result.available,1);assert.equal(result.expected,2);
});

const {finalistPositionRows}=require('../site/app.js');
test('finalist positional averages pool appearances and exclude missing ranks, benches and open seasons',()=>{
 const p=(id,position,rank,slot=position)=>({id,position,season_position_rank:rank,slot});
 const t=(place,starters)=>({final_place:place,final_lineup:{starters,bench:[p('bench','RB',1)]}});
 const s={year:2025,complete:true,teams:[t(1,[p('a','RB',2),p('b','RB',8,'FLEX'),p('b','RB',8),p('c','QB',3,'SUPER_FLEX'),p('0','RB',1)]),t(2,[p('d','RB',20),p('e','RB',null)])]};
 const r=finalistPositionRows([s,{...s,year:2026,complete:false}]);
 assert.deepEqual(r.rows.find(x=>x[0]==='RB'),['RB','5.0','20.0','10.0',3]);
 assert.deepEqual(r.rows.find(x=>x[0]==='QB'),['QB','3.0','—','3.0',1]);
 assert.equal(r.expected,5);assert.equal(r.ranked,4);
 assert.equal(finalistPositionRows([s,s]).ranked,4);
 assert.deepEqual(finalistPositionRows([{...s,complete:false}]).rows,[]);
});

test('finalist position ranks average each season first, then weight seasons equally',()=>{
 const p=(id,rank)=>({id,name:id,position:'WR',season_position_rank:rank});
 const team=(place,players)=>({final_place:place,final_lineup:{starters:players}});
 const s1={year:2024,complete:true,teams:[team(1,[p('Moore',14),p('Smith-Njigba',6),p('Brown',202)]),team(2,[p('r1',18)])]};
 const s2={year:2025,complete:true,teams:[team(1,[p('a',2),p('b',4)]),team(2,[p('r2',10),p('r3',20),p('r4',30)])]};
 const one=finalistPositionRows([s1]);
 assert.deepEqual(one.rows.find(x=>x[0]==='WR'),['WR','74.0','18.0','60.0',4]);
 const all=finalistPositionRows([s1,s2]);
 assert.deepEqual(all.rows.find(x=>x[0]==='WR'),['WR','38.5','19.0','36.6',9]);
 assert.equal(all.breakdown.find(g=>g.pos==='WR').seasons.find(s=>s.year===2024).champAvg,74);
});

const {draftFlow}=require('../site/app.js');
test('draft flow shows actual snake turns and third round reversal',()=>{
 const make=orders=>({picks:orders.flatMap((slots,i)=>slots.map((slot,j)=>({slot,round:i+1,pick:i*3+j+1})))});
 const snake=make([[1,2,3],[3,2,1],[1,2,3]]);
 const normal=draftFlow(snake);
 assert.equal(normal.arrows.get(snake.picks[0]).glyph,'→');assert.equal(normal.arrows.get(snake.picks[2]).glyph,'↓');
 assert.equal(normal.arrows.get(snake.picks[3]).glyph,'←');assert.equal(normal.arrows.get(snake.picks[5]).glyph,'↓');
 assert.equal(normal.reversal,false);assert.equal(normal.arrows.has(snake.picks.at(-1)),false);
 const third=make([[1,2,3],[3,2,1],[3,2,1],[1,2,3]]);
 const flow=draftFlow(third);
 assert.equal(flow.reversal,true);assert.equal(flow.rounds.get(3),-1);assert.equal(flow.arrows.get(third.picks[5]).glyph,'↘');
 assert.equal(flow.arrows.get(third.picks[8]).glyph,'↓');assert.equal(flow.rounds.get(4),1);
 const linear=make([[1,2,3],[1,2,3]]);
 assert.equal(draftFlow(linear).arrows.get(linear.picks[2]).glyph,'↙');
});
test('draft flow does not invent a next pick across missing or ambiguous records',()=>{
 const a={pick:1,round:1,slot:1},b={pick:3,round:1,slot:3},c={pick:4,round:2,slot:3},duplicate={...c};
 const flow=draftFlow({picks:[duplicate,b,a,c]});
 assert.equal(flow.arrows.size,0);
});

test('total PF sums attributed regular-season game points and respects season filter',()=>{
 const m=[{id:'a',name:'A',active:true}];
 const seasons=[{year:2024,games:[{manager_id:'a',result:'W',points:123.45},{manager_id:'a',result:'L',points:101.25},{manager_id:null,result:'W',points:300}]},{year:2025,games:[{manager_id:'a',result:'W',points:98.7}]}];
 assert.equal(rankingRows(seasons,m)[0][7],'323.40');
 assert.equal(rankingRows([seasons[0]],m)[0][7],'224.70');
 assert.equal(sortCell(rankingRows(seasons,m)[0][7]),323.4);
});
