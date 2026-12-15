'use strict';
const $=id=>document.getElementById(id), el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};let archive={seasons:[],managers:[]},page='overview';
const mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null,fmt=(x,d=1)=>x==null?'—':Number(x).toFixed(d),pct=x=>x==null?'—':fmt(x*100)+'%';
const name=id=>archive.managers.find(m=>m.id===id)?.name||(id?'Manager '+id:'Unverified');
const sortCell=v=>{if(v==null||v==='—')return null;if(typeof v==='number')return v;const s=String(v);if(/^-?\d+(\.\d+)?%?$/.test(s))return parseFloat(s);const grades=['F','D-','D','D+','C-','C','C+','B-','B','B+','A-','A','A+'];return grades.includes(s)?grades.indexOf(s):s;};
function help(text){const d=el('details');d.className='grading-info table-help';d.append(el('summary','How to read this table'),el('p',text));$('content').append(d);}
function table(title,headers,rows,description=null){
 const c=$('content');if(title)c.append(el('h2',title));if(description)help(description);if(!rows.length){c.append(el('p','No eligible data yet.'));return;}
 const wrap=el('div');wrap.className='tablewrap sortable-table';wrap.tabIndex=0;
 const t=el('table'),h=el('thead'),tr=el('tr'),b=el('tbody');h.append(tr);t.append(h,b);wrap.append(t);c.append(wrap);
 let col=null,dir=1;
 function draw(){
 tr.replaceChildren();b.replaceChildren();
 headers.forEach((x,i)=>{const th=el('th'),button=el('button',x+(col===i?(dir===1?' ↑':' ↓'):''));button.type='button';th.scope='col';th.setAttribute('aria-sort',col===i?(dir===1?'ascending':'descending'):'none');button.onclick=()=>{dir=col===i?-dir:1;col=i;draw();};th.append(button);tr.append(th);});
 const ordered=col==null?rows:[...rows].sort((a,b)=>compareValues(sortCell(a[col]),sortCell(b[col]),dir));
 for(const row of ordered){const r=el('tr');row.forEach(x=>r.append(el('td',x??'—')));b.append(r);}
 }draw();
}
function note(s){const p=el('p',s);p.className='note';$('content').append(p);}
function cards(rows){const div=el('div');div.className='cards';for(const [label,v] of rows){const c=el('div');c.className='card';c.append(el('span',label),el('strong',v));div.append(c);}$('content').append(div);}
function draftRows(seasons){const rows=[];for(const s of seasons){const ds=s.drafts.filter(d=>d.status==='complete'&&['snake','linear'].includes(d.type));if(ds.length!==1)continue;const d=ds[0];for(const [slot,rid] of Object.entries(d.slots)){const t=s.teams.find(t=>t.roster_id===rid);if(!t)continue;const picks=d.picks.filter(p=>p.roster_id===rid).sort((a,b)=>a.pick-b.pick);const pos=r=>{const a=picks.filter(p=>p.round===r);return a.length===1?a[0].position:null;};rows.push({s,t,slot:Number(slot),pos,picks});}}return rows;}

const displayPositions=['QB','RB','WR','TE','Other'];
const displayPos=p=>p==null||p===''?null:displayPositions.slice(0,4).includes(p)?p:'Other';
const posClass=p=>displayPositions.slice(0,4).includes(p)?'pos-'+p:'';
function summarize(rows,key){const groups=new Map();for(const r of rows){const k=key(r);if(k==null)continue;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);}return [...groups].sort(([a],[b])=>String(a).localeCompare(String(b),undefined,{numeric:true})).map(([k,a])=>{const placed=a.filter(r=>r.s.complete&&r.t.final_place!=null),post=a.filter(r=>r.s.complete&&r.t.playoffs!=null),reg=a.filter(r=>r.t.games);return [k,fmt(mean(placed.map(r=>r.t.final_place))),fmt(mean(reg.map(r=>r.t.points/r.t.games))),pct(mean(reg.map(r=>(r.t.wins+.5*r.t.ties)/r.t.games))),pct(mean(post.map(r=>Number(r.t.playoffs)))),pct(mean(placed.map(r=>Number(r.t.final_place===1)))),...([1,2,3].map(p=>placed.length?placed.filter(r=>r.t.final_place===p).length:null)),placed.length?placed.filter(r=>r.t.final_place<=3).length:null];});}
const statHeaders=['Average Finish','PPG','Win %','Playoff %','Title %','1st','2nd','3rd','Top 3'];

function boardModel(d){
 const valid=x=>Number.isInteger(Number(x))&&Number(x)>0,picks=d.picks||[];
 const slots=[...new Set([...Object.keys(d.slots||{}),...picks.map(p=>p.slot)].filter(valid).map(Number))].sort((a,b)=>a-b);
 const rounds=[...new Set([...Array.from({length:valid(d.rounds)?Math.min(Number(d.rounds),100):0},(_,i)=>i+1),...picks.map(p=>p.round).filter(valid).map(Number)])].sort((a,b)=>a-b);
 const cells=new Map();for(const p of picks){if(!valid(p.slot)||!valid(p.round))continue;const k=Number(p.round)+':'+Number(p.slot);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(p);}
 return {slots,rounds,cells,unplaced:picks.filter(p=>!valid(p.slot)||!valid(p.round))};
}
function picker(picks){if(!picks.length||picks.some(p=>!p.manager_id))return null;const ids=[...new Set(picks.map(p=>p.manager_id))];return ids.length===1?ids[0]:null;}
let selectedDraft=null;
function pickGradeDetails(p){
 if(p.grade_score==null)return 'Not graded: insufficient historical data or unsupported position.';
 if(p.grade_version!==3)return 'Retrospective grade '+p.grade;
 return 'Grade '+p.grade+' ('+fmt(p.grade_score)+') · '+(p.hit?'Hit':'Miss')+'\nFantasy points: '+fmt(p.points)+'\nPosition replacement points: '+fmt(p.replacement_value)+'\nActual utility: '+fmt(p.value)+' · Expected utility: '+fmt(p.expected_value)+'\nValue returned: '+pct(p.return_ratio)+'\nHindsight value rank: '+fmt(p.redraft_rank)+' · Original comparable rank: '+p.expected_rank+(p.low_output?'\nVery low production: automatic F / miss.':'')+'\nNext two rounds benchmark: '+fmt(p.local_opportunity_value)+' · Minimum value: '+fmt(p.minimum_value);
}

function draftHistory(s){
 const entries=s.flatMap(s=>s.drafts.map(d=>({s,d})));if(!entries.length){note('No drafts available.');return;}
 const select=el('select');select.setAttribute('aria-label','Historical draft');for(const {s,d} of entries){const o=el('option',s.year+' · '+d.type+' · '+d.status);o.value=d.id;select.append(o);}if(entries.some(x=>x.d.id===selectedDraft))select.value=selectedDraft;$('content').append(select);
 const panel=el('div');$('content').append(panel);
 const draw=()=>{selectedDraft=select.value;panel.replaceChildren();const {s,d}=entries.find(x=>x.d.id===selectedDraft)||entries[0],m=boardModel(d);
 panel.append(el('h2',s.year+' Draft Board'));const legend=el('div');legend.className='legend';for(const p of displayPositions){const n=el('span',p);n.className=posClass(p);legend.append(n);}panel.append(legend);const boardHelp=el('details');boardHelp.className='grading-info';boardHelp.append(el('summary','Draft board help'),el('p','Columns follow original draft slots. Pick grades use retrospective production relative to draft-slot opportunity. A low-output pick can receive F even in the last round. Select or hover a grade for details; on smaller screens swipe horizontally.'));panel.append(boardHelp);
 const supported=['snake','linear'].includes(d.type)&&m.slots.length&&m.rounds.length;
 if(supported){const scroll=el('div');scroll.className='board-scroll';scroll.tabIndex=0;const board=el('div');board.className='board';board.style.setProperty('--slots',m.slots.length);
 const corner=el('div','RD');corner.className='board-head';board.append(corner);
 for(const slot of m.slots){const rid=d.slots?.[String(slot)],id=d.slot_managers?.[String(slot)]||picker(d.picks.filter(p=>rid!=null&&Number(p.roster_id)===Number(rid)));const h=el('div');h.className='board-head';h.append(el('small','Slot '+slot),el('div',id?name(id):rid!=null?'Roster '+rid:'Slot '+slot));board.append(h);}
 for(const round of m.rounds){const h=el('div','R'+round);h.className='round-head';board.append(h);for(const slot of m.slots){const a=m.cells.get(round+':'+slot)||[];if(!a.length){const e=el('div','—');e.className='pick-card empty';board.append(e);continue;}const stack=el('div');stack.className='pick-stack';for(const p of a){const card=el('div');card.className='pick-card '+posClass(p.position);card.append(el('small','#'+(p.pick??'—')+' · '+(displayPos(p.position)||'—')),el('strong',p.player||'Unknown player'));if(p.grade){const g=el('em',p.grade+' · '+fmt(p.points)+' pts');g.title=pickGradeDetails(p);g.tabIndex=0;g.setAttribute('aria-label',g.title);g.onclick=e=>{e.stopPropagation();const open=card.querySelector('.pick-grade-details');if(open){open.remove();return;}const desc=el('div',pickGradeDetails(p));desc.className='pick-grade-details';desc.style.whiteSpace='pre-line';desc.style.fontSize='11px';card.append(desc);};g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();g.click();}};g.setAttribute('role','button');card.append(g);}const rid=d.slots?.[String(slot)];if(rid!=null&&p.roster_id!=null&&Number(rid)!==Number(p.roster_id))card.append(el('em','To: '+(p.manager_id?name(p.manager_id):'Roster '+p.roster_id)));stack.append(card);}board.append(stack);}}
 scroll.append(board);panel.append(scroll);}
 const fallback=supported?m.unplaced:d.picks;if(fallback.length){panel.append(el('h2',supported?'Unplaced selections':'Draft selections'));const wrap=el('div');wrap.className='tablewrap';const t=el('table');for(const [i,row] of [['Pick','Round','Player','Position','Recorded picker'],...fallback.map(p=>[p.pick,p.round,p.player,displayPos(p.position),name(p.manager_id)])].entries()){const tr=el('tr');row.forEach(x=>tr.append(el(i?'td':'th',x??'—')));t.append(tr);}wrap.append(t);panel.append(wrap);}
 };select.onchange=draw;draw();
}
function gradeLabel(x){if(x==null)return '—';for(const [n,l] of [[97,'A+'],[93,'A'],[90,'A-'],[87,'B+'],[83,'B'],[80,'B-'],[77,'C+'],[73,'C'],[70,'C-'],[67,'D+'],[63,'D'],[60,'D-']])if(x>=n)return l;return 'F';}

let managerStatus='All', managerSort={key:'manager',direction:1};
function managerDraftRows(s){
 const rows=[];
 for(const season of s)for(const d of season.drafts){
   if(d.status!=='complete')continue;
   const g=new Map();
   for(const p of d.picks){if(p.roster_id==null)continue;if(!g.has(p.roster_id))g.set(p.roster_id,[]);g.get(p.roster_id).push(p);}
   for(const [rid,a] of g){
     const id=picker(a);if(!id)continue;
     const t=season.teams.find(t=>Number(t.roster_id)===Number(rid));
     rows.push({id,year:season.year,seasonId:season.id,rid,picks:a,playoffs:t?.playoffs??null,finish:season.complete?t?.final_place??null:null,complete:season.complete,grades:d.team_grades?.[String(rid)]});
   }
 }
 return rows;
}
function gradeInfo(a,position=null){
 const picks=a.flatMap(r=>r.picks).filter(p=>displayPositions.slice(0,4).includes(p.position)&&(position==null||displayPos(p.position)===position));
 const graded=picks.filter(p=>Number.isFinite(p.grade_score)&&typeof p.hit==='boolean');
 const total=picks.length,n=graded.length;
 const hit=n?graded.filter(p=>p.hit).length/n:null;
 const coverage=total?n/total:0;
 // Keep original coverage threshold for comparable overall/position scores.
 let score=null;
 if(n&&coverage>=.8){
   const weights=graded.map(p=>1/Math.pow(Math.max(1,Number(p.round)||1),.75));
   score=graded.reduce((sum,p,i)=>sum+p.grade_score*weights[i],0)/weights.reduce((sum,w)=>sum+w,0);
 }
 return {score,hit,n,total,coverage};
}
function managerRecords(s,all){
 const groups=new Map();
 for(const r of managerDraftRows(s)){
   // On a single-season view retain separate roster rows if a manager drafted more than one roster.
   const key=all?r.id:r.id+':'+r.seasonId+':'+r.rid;
   if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);
 }
 return [...groups.values()].map(a=>{
   const id=a[0].id,post=a.filter(r=>r.playoffs!=null),final=a.filter(r=>r.finish!=null);
   // A team outcome belongs to a season/roster, not to every separate draft event.
   const unique=rows=>[...new Map(rows.map(r=>[r.seasonId+':'+r.rid,r])).values()];
   const outcomes=unique(post),places=unique(final),g=gradeInfo(a);
   const playoffs=outcomes.filter(r=>r.playoffs).length, titles=places.filter(r=>r.finish===1).length;
   const positions=Object.fromEntries(displayPositions.map(p=>[p,gradeInfo(a,p)]));
   return {id,manager:name(id),status:archive.managers.find(m=>m.id===id)?.active?'Current':'Former',drafts:a.length,playoffs:outcomes.length?playoffs:null,playoffRate:outcomes.length?playoffs/outcomes.length:null,championships:places.length?titles:null,finish:mean(places.map(r=>r.finish)),grade:g.score,hit:g.hit,info:g,positions,outcomeCount:outcomes.length,finishCount:places.length,provisional:a.some(r=>!r.complete)};
 });
}
function compareValues(a,b,direction){
 if(a==null)return b==null?0:1;
 if(b==null)return -1;
 return direction*(typeof a==='number'&&typeof b==='number'?a-b:String(a).localeCompare(String(b),undefined,{numeric:true,sensitivity:'base'}));
}
function gradeTip(g){return !g.total?'No picks at this position.':g.n+'/'+g.total+' picks graded. '+(g.score==null?'Grade unavailable until at least 80% of picks can be evaluated.':'Grade weighted toward earlier draft rounds (round to the power −0.75).');}
function managerDrafts(s){
 const all=$('season').value==='all', records=managerRecords(s,all);
 const filter=el('div');filter.className='manager-controls';
 const label=el('label','Status '),status=el('select');status.setAttribute('aria-label','Manager status');
 for(const v of ['All','Current','Former']){const o=el('option',v==='All'?'All managers':v);o.value=v;status.append(o);}
 status.value=managerStatus;label.append(status);filter.append(label);
 const sortLabel=el('label','Sort by '),sort=el('select');sort.setAttribute('aria-label','Sort column');
 const dir=el('button');dir.type='button';dir.className='sort-direction';
 const columns=[
 {key:'manager',label:'Manager'},{key:'status',label:'Status'},
 ...(all?[{key:'drafts',label:'Drafts'},{key:'playoffs',label:'Playoffs'},{key:'playoffRate',label:'Playoff %',format:pct},{key:'championships',label:'Championships'}]:[{key:'playoffs',label:'Playoffs',format:v=>v==null?'—':v?'Yes':'No'}]),
 {key:'finish',label:all?'Average Finish':'Finish',format:v=>fmt(v,all?1:0)},
 {key:'hit',label:'Hit Rate',format:pct},{key:'grade',label:'Grade',format:gradeLabel},
 ...displayPositions.slice(0,4).map(p=>({key:'pos-'+p,label:p,format:gradeLabel}))
 ];
 for(const c of columns){const o=el('option',c.label);o.value=c.key;sort.append(o);}
 if(!columns.some(c=>c.key===managerSort.key))managerSort={key:'manager',direction:1};
 sort.value=managerSort.key;sortLabel.append(sort);filter.append(sortLabel,dir);
 $('content').append(filter);
 const details=el('details');details.className='grading-info';details.append(el('summary','How are Hit Rate and Grades calculated?'));
 details.append(el('p','Hit Rate: a pick is a hit if its actual production utility returns at least 85% of the value benchmark for that selection and is above the minimum production requirement. Zero or very low output (10% or less of positional replacement points) is always a miss. A small shortfall can still qualify as a hit; finding a productive player late is rewarded.'));
 details.append(el('p','Grade: the benchmark combines hindsight draft-slot value, the upper quartile of alternatives actually selected over the next two rounds, and a minimum useful-production floor informed by undrafted players. Utility rewards production above replacement and gives partial credit for backup production. Returning expected value is B−; 2x expected value is A+. Very low output is an F even in the final round, but its impact on the team grade is smaller. Overall and position grades weight picks by round to the power −0.75 and require 80% coverage. All values are retrospective; current-season results are provisional.'));
 details.append(el('p','Playoff % uses team seasons with a known playoff outcome. Draft results reflect the recorded drafter, not necessarily the manager for the full season. Average Finish and Championships use known final placements only. An unfinished season has no final finish yet.'));
 $('content').append(details);
 const wrap=el('div');wrap.className='tablewrap manager-table';wrap.tabIndex=0;wrap.setAttribute('aria-label','Scrollable manager draft performance table');
 const t=el('table'),head=el('thead'),tr=el('tr'),body=el('tbody');head.append(tr);t.append(head,body);wrap.append(t);$('content').append(wrap);
 const empty=el('p','No matching managers.');empty.hidden=true;$('content').append(empty);
 const value=(r,k)=>k.startsWith('pos-')?r.positions[k.slice(4)]?.score:r[k];
 const update=()=>{
  const visible=records.filter(r=>managerStatus==='All'||r.status===managerStatus).sort((a,b)=>compareValues(value(a,managerSort.key),value(b,managerSort.key),managerSort.direction)||a.manager.localeCompare(b.manager));
  sort.value=managerSort.key;dir.textContent=managerSort.direction===1?'Ascending ↑':'Descending ↓';dir.setAttribute('aria-label','Reverse sort direction');
  tr.replaceChildren();body.replaceChildren();
  for(const c of columns){const th=el('th');th.scope='col';const b=el('button',c.label+(managerSort.key===c.key?(managerSort.direction===1?' ↑':' ↓'):''));b.type='button';
   th.setAttribute('aria-sort',managerSort.key===c.key?(managerSort.direction===1?'ascending':'descending'):'none');
   b.onclick=()=>{managerSort={key:c.key,direction:managerSort.key===c.key?-managerSort.direction:['manager','status','finish'].includes(c.key)?1:-1};update();};th.append(b);tr.append(th);}
  for(const r of visible){const row=el('tr');for(const c of columns){const v=value(r,c.key),td=el('td',c.format?c.format(v):v??'—');
    if(c.key==='hit'||c.key==='grade'||c.key.startsWith('pos-')){const g=c.key.startsWith('pos-')?r.positions[c.key.slice(4)]:r.info;td.title=gradeTip(g)+(r.provisional?' Includes provisional season data.':'');td.tabIndex=0;td.setAttribute('aria-label',td.textContent+'. '+td.title);}
    if(c.key==='playoffRate')td.title=r.outcomeCount+' team seasons with known playoff outcome';
    if(c.key==='finish'||c.key==='championships')td.title=r.finishCount+' team seasons with known final placement';
    row.append(td);}body.append(row);}
  empty.hidden=visible.length>0;wrap.hidden=!visible.length;
 };
 status.onchange=()=>{managerStatus=status.value;update();};
 sort.onchange=()=>{managerSort={key:sort.value,direction:['manager','status','finish'].includes(sort.value)?1:-1};update();};
 dir.onclick=()=>{managerSort.direction*=-1;update();};update();
}


function championshipRows(seasons,resolveName=name){
 return [...seasons].sort((a,b)=>b.year-a.year).map(s=>{
  if(!s.complete)return [s.year,'Pending',null,null,null];
  const winners=(s.teams||[]).filter(t=>t.final_place===1);
  if(winners.length!==1)return [s.year,'Unverified',null,null,null];
  const t=winners[0],rid=String(t.roster_id);
  // Do not attribute a championship to a recorded drafter if ownership is disputed.
  const owner=t.confirmed_manager_id||t.inferred_manager_id;
  const champion=owner?resolveName(owner):'Roster '+rid+' (unverified)';
  const drafts=(s.drafts||[]).filter(d=>d.status==='complete'&&['snake','linear'].includes(d.type));
  const d=drafts.length===1?drafts[0]:null;
  const slots=d?Object.entries(d.slots||{}).filter(([slot,id])=>String(id)===rid&&Number.isInteger(Number(slot))&&Number(slot)>0):[];
  const picks=d?(d.picks||[]).filter(p=>String(p.roster_id)===rid&&p.pick!=null&&Number.isFinite(Number(p.pick))&&Number(p.pick)>0).sort((a,b)=>Number(a.pick)-Number(b.pick)):[];
  const ppg=Number.isFinite(t.points)&&t.games>0?fmt(t.points/t.games):null;
  return [s.year,champion,ppg,slots.length===1?Number(slots[0][0]):null,displayPos(picks[0]?.position)];
 });
}


function overviewTable(s){
 const rows=championshipRows(s), seasons=[...s].sort((a,b)=>b.year-a.year),c=$('content');
 const wrap=el('div');wrap.className='tablewrap overview-table';const t=el('table'),h=el('thead'),hr=el('tr'),b=el('tbody');
 ['Year','Champion Roster','PPG','Draft Pick','First Position Selected'].forEach(v=>hr.append(el('th',v)));h.append(hr);t.append(h,b);wrap.append(t);c.append(wrap);
 rows.forEach((row,i)=>{
  const season=seasons[i],champ=(season.teams||[]).filter(t=>t.final_place===1);
  const expandable=season.complete&&champ.length===1;
  const r=el('tr');r.className='champion-row';const detail=el('tr');detail.className='champion-detail';detail.hidden=true;
  const td=el('td');td.colSpan=5;const section=el('div');section.className='lineup-panel';td.append(section);detail.append(td);
  row.forEach((v,j)=>{const cell=el('td');if(j===1&&expandable){const button=el('button','▸ '+v);button.type='button';button.className='expand-roster';button.setAttribute('aria-expanded','false');cell.append(button);const toggle=()=>{detail.hidden=!detail.hidden;button.textContent=(detail.hidden?'▸ ':'▾ ')+v;button.setAttribute('aria-expanded',String(!detail.hidden));};button.onclick=e=>{e.stopPropagation();toggle();};r.onclick=toggle;}else cell.textContent=v??'—';r.append(cell);});
  if(expandable){const lineup=champ[0].final_lineup;section.append(el('h3',lineup?'Week '+lineup.week+' · Final Starting Roster':'Final Starting Roster'));
   if(!lineup)section.append(el('p','The final historical matchup lineup was not available.'));
   else{const roster=el('div');roster.className='roster-grid';for(const p of lineup.starters){const card=el('div');card.className='roster-player '+posClass(p.position);card.append(el('small',p.slot||'Starter'),el('strong',p.name),el('span',p.points==null?'—':fmt(p.points)+' pts'));roster.append(card);}section.append(roster);if(lineup.bench?.length){section.append(el('h3','Bench'));const bench=el('div');bench.className='roster-grid';for(const p of lineup.bench){const card=el('div');card.className='roster-player '+posClass(p.position);card.append(el('small',displayPos(p.position)||'BN'),el('strong',p.name),el('span',p.points==null?'—':fmt(p.points)+' pts'));bench.append(card);}section.append(bench);}}
  }
  b.append(r);if(expandable)b.append(detail);
 });
}
function positionOrder(r,last=false){
 const ordered=[...r.picks].sort((a,b)=>Number(a.pick)-Number(b.pick));
 const positions=[...new Set(ordered.map(p=>p.position).filter(p=>displayPositions.slice(0,4).includes(p)))];
 if(last&&positions.length!==4)return null;
 return last?positions[positions.length-1]??null:positions[0]??null;
}
let selectedRound=2;
function strategyPage(s){
 const a=draftRows(s.filter(x=>x.complete));
 const outcomes='Average Finish and finish counts use completed seasons with known final placements. PPG and Win % use regular-season head-to-head results. Top 3 is the total of first, second and third place finishes.';
 table('Draft Slot',['Pick',...statHeaders],summarize(a,r=>r.slot),outcomes);
 table('First Two Picks — Average Finish',['First Two Picks',...statHeaders],summarize(a,r=>r.pos(1)&&r.pos(2)?displayPos(r.pos(1))+' – '+displayPos(r.pos(2)):null),'Compares the position groups taken in rounds 1 and 2, in order. '+outcomes);
 const h=el('h2','Position by Round');$('content').append(h);help('Compare teams that selected each position in the chosen round. '+outcomes);
 const label=el('label','Round '),select=el('select');const max=Math.max(2,...a.flatMap(r=>r.picks.map(p=>Number(p.round)||0)));for(let i=2;i<=max;i++){const o=el('option',String(i));o.value=String(i);select.append(o);}if(selectedRound>max)selectedRound=2;select.value=String(selectedRound);label.append(select);$('content').append(label);const anchor=el('div');$('content').append(anchor);
 const update=()=>{selectedRound=Number(select.value);if(anchor.nextSibling)anchor.nextSibling.remove();const c=$('content');table(null,['Position',...statHeaders],summarize(a,r=>displayPos(r.pos(selectedRound))));const node=c.lastChild;anchor.after(node);};select.onchange=update;update();
 table('First Position Group Drafted',['Position',...statHeaders],summarize(a,r=>positionOrder(r)), 'The first core position selected in the draft. '+outcomes);
 table('Last Position Group Drafted',['Position',...statHeaders],summarize(a,r=>positionOrder(r,true)), 'The last of QB, RB, WR and TE to be selected for the first time, not the final pick. Teams that never drafted all four core positions are excluded. '+outcomes);
}

function render(){const isOverview=page==='overview';$('filters').hidden=isOverview;const s=isOverview?archive.seasons:archive.seasons.filter(x=>$('season').value==='all'||x.id===$('season').value);const status=$('status');if(isOverview)$('content').after(status);else $('filters').before(status);$('content').replaceChildren();$('heading').textContent={overview:'Overview',strategy:'Draft Stats',drafts:'Draft History','manager-drafts':'Manager Drafts',managers:'Manager Rankings',review:'Ownership Review'}[page];document.querySelectorAll('nav [data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===page));$('draft-toggle').classList.toggle('active',['drafts','strategy','manager-drafts'].includes(page));
if(!s.length){note('No league data imported yet. Run the GitHub Actions refresh to populate the archive.');return;}
if(page==='overview')overviewTable(s);
if(page==='strategy')strategyPage(s);
if(page==='drafts')draftHistory(s);
if(page==='manager-drafts')managerDrafts(s);
if(page==='managers'){help('Rankings include verified and provisional weeks when the recorded draft manager agrees with the season roster owner. Conflicts remain unassigned until reviewed. Provisional records may change after ownership confirmation. H2H regular season only; median games and playoff records are not yet included.');const groups=new Map();for(const x of s)for(const g of x.games)if(g.manager_id){if(!groups.has(g.manager_id))groups.set(g.manager_id,[]);groups.get(g.manager_id).push(g);}table('Career Standings (Verified + Provisional)',['Manager','Status','Games','Verified','Provisional','W','L','T','Win %','PPG'],archive.managers.map(m=>{const g=groups.get(m.id)||[],w=g.filter(x=>x.result==='W').length,l=g.filter(x=>x.result==='L').length,t=g.length-w-l;return {m,g,w,l,t,rate:g.length?(w+.5*t)/g.length:null};}).sort((a,b)=>(b.rate??-1)-(a.rate??-1)||b.g.length-a.g.length).map(r=>[r.m.name,r.m.active?'Current':'Former',r.g.length||'—',r.g.filter(g=>g.ownership_source==='verified').length,r.g.filter(g=>g.ownership_source==='inferred').length,r.g.length?r.w:'—',r.g.length?r.l:'—',r.g.length?r.t:'—',pct(r.rate),fmt(mean(r.g.map(x=>x.points)))]));}
if(page==='review'){help('Provide the actual manager and inclusive week range for each roster. The reported owner is an API snapshot, and a draft picker is evidence only. Matching draft and snapshot owner weeks are provisional; conflicting or unknown ownership stays excluded. Confirm or correct these assignments to finalize career statistics.');table('Season ownership evidence',['Year','Roster','Reported owner','Draft pickers','Verified weeks','Provisional weeks','Recorded games','Review status'],s.flatMap(x=>x.teams.map(t=>[x.year,t.roster_id,name(t.snapshot_owner_id),[...new Set(x.drafts.flatMap(d=>d.picks.filter(p=>p.roster_id===t.roster_id&&p.manager_id).map(p=>name(p.manager_id))))].join(', ')||'—',t.ownership_verified_weeks,t.ownership_inferred_weeks||0,t.games,t.ownership_status])));}}
if(typeof module!=='undefined'&&module.exports)module.exports={gradeInfo,compareValues,displayPos,managerRecords,summarize,championshipRows,positionOrder,sortCell,pickGradeDetails};
if(typeof document!=='undefined'){
const toggle=$('draft-toggle'),menu=$('draft-menu');function closeMenu(){menu.hidden=true;toggle.setAttribute('aria-expanded','false');}toggle.onclick=()=>{menu.hidden=!menu.hidden;toggle.setAttribute('aria-expanded',String(!menu.hidden));};document.addEventListener('click',e=>{if(!e.target.closest('.dropdown'))closeMenu();});document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeMenu();toggle.focus();}});document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>{page=b.dataset.page;closeMenu();render();});$('season').onchange=render;fetch('data/archive.json').then(r=>{if(!r.ok)throw Error('Archive unavailable');return r.json();}).then(d=>{archive=d;for(const s of d.seasons){const o=el('option',s.year);o.value=s.id;$('season').append(o);}$('status').textContent=d.updated?'Data refreshed '+new Date(d.updated).toLocaleString():'Awaiting first data import';render();}).catch(e=>{$('status').textContent=e.message;render();});

}
