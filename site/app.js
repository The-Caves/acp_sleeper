'use strict';
const $=id=>document.getElementById(id), el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};let archive={seasons:[],managers:[]},page='overview';
const mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null,fmt=(x,d=1)=>x==null?'—':Number(x).toFixed(d),pct=x=>x==null?'—':fmt(x*100)+'%';
const name=id=>archive.managers.find(m=>m.id===id)?.name||(id?'Manager '+id:'Unverified');
const sortCell=v=>{if(v==null||v==='—')return null;if(typeof v==='object'&&Number.isFinite(v.amount))return v.amount;if(typeof v==='number')return v;const s=String(v);if(/^-?\d+(\.\d+)?%?$/.test(s))return parseFloat(s);const grades=['F','D-','D','D+','C-','C','C+','B-','B','B+','A-','A','A+'];return grades.includes(s)?grades.indexOf(s):s;};
function helpSection(parent,label,body){const section=el('section');section.className='help-section';if(label)section.append(el('strong',label));section.append(el('p',body));parent.append(section);}
function help(text,target=$('content')){
 const d=el('details');d.className='grading-info table-help';d.append(el('summary','How to Read This Table'));
 if(Array.isArray(text)){for(const [label,body] of text)helpSection(d,label,body);}
 else {const sentences=text.match(/[^.!?]+[.!?]?(?:\s|$)/g)||[text];for(const sentence of sentences)if(sentence.trim())helpSection(d,null,sentence.trim());}
 target.append(d);
}
function statusTag(value){const span=el('span',value);span.className='status-tag '+(value==='Active'?'status-active':'status-inactive');return span;}
function gradeTone(value){const g=String(value||'');return g.startsWith('A')?'grade-a':g.startsWith('B')?'grade-b':g.startsWith('C')?'grade-c':g.startsWith('D')||g==='F'?'grade-f':'';}
function table(title,headers,rows,description=null,target=$('content')){
 const c=target;if(title)c.append(el('h2',title));if(description)help(description,c);if(!rows.length){c.append(el('p','No eligible data yet.'));return;}
 const wrap=el('div');wrap.className='tablewrap sortable-table';wrap.tabIndex=0;
 const t=el('table'),h=el('thead'),tr=el('tr'),b=el('tbody');h.append(tr);t.append(h,b);wrap.append(t);c.append(wrap);
 let col=null,dir=1;
 function draw(){
 tr.replaceChildren();b.replaceChildren();
 headers.forEach((x,i)=>{const th=el('th'),button=el('button',x+(col===i?(dir===1?' ↑':' ↓'):''));button.type='button';th.scope='col';th.setAttribute('aria-sort',col===i?(dir===1?'ascending':'descending'):'none');button.onclick=()=>{dir=col===i?-dir:1;col=i;draw();};th.append(button);tr.append(th);});
 const ordered=col==null?rows:[...rows].sort((a,b)=>compareValues(sortCell(a[col]),sortCell(b[col]),dir));
 for(const row of ordered){const r=el('tr');row.forEach((x,i)=>{const td=el('td',x??'—');if(headers[i]==='Status'&&['Active','Inactive'].includes(x)){td.replaceChildren(statusTag(x));}if(headers[i]==='Earnings'){td.replaceChildren(earningsCell(x));td.classList.add('earnings-column');}if((headers[0]==='Player'||headers[0]==='Position')&&headers[i]==='Position'&&x!=='—'){td.replaceChildren(homePosition(x));}if(headers[0]==='Player'&&headers[i]==='Championships'&&x>0)td.classList.add('player-title-count');r.append(td);});b.append(r);}
 }draw();
}
function note(s){const p=el('p',s);p.className='note';$('content').append(p);}
function cards(rows){const div=el('div');div.className='cards';for(const [label,v] of rows){const c=el('div');c.className='card';c.append(el('span',label),el('strong',v));div.append(c);}$('content').append(div);}
function draftRows(seasons){const rows=[];for(const s of seasons){const ds=s.drafts.filter(d=>d.status==='complete'&&['snake','linear'].includes(d.type));if(ds.length!==1)continue;const d=ds[0];for(const [slot,rid] of Object.entries(d.slots)){const t=s.teams.find(t=>t.roster_id===rid);if(!t)continue;const picks=d.picks.filter(p=>p.roster_id===rid).sort((a,b)=>a.pick-b.pick);const pos=r=>{const a=picks.filter(p=>p.round===r);return a.length===1?a[0].position:null;};rows.push({s,t,slot:Number(slot),pos,picks});}}return rows;}

const displayPositions=['QB','RB','WR','TE','Other'];
const displayPos=p=>p==null||p===''?null:displayPositions.slice(0,4).includes(p)?p:'Other';
const posClass=p=>displayPositions.slice(0,4).includes(p)?'pos-'+p:'';
function summarize(rows,key){const groups=new Map();for(const r of rows){const k=key(r);if(k==null)continue;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);}return [...groups].sort(([a],[b])=>String(a).localeCompare(String(b),undefined,{numeric:true})).map(([k,a])=>{const placed=a.filter(r=>r.s.complete&&r.t.final_place!=null),post=a.filter(r=>r.s.complete&&r.t.playoffs!=null),reg=a.filter(r=>r.t.games);return [k,fmt(mean(placed.map(r=>r.t.final_place))),fmt(mean(reg.map(r=>r.t.points/r.t.games))),pct(mean(reg.map(r=>(r.t.wins+.5*r.t.ties)/r.t.games))),pct(mean(post.map(r=>Number(r.t.playoffs)))),pct(mean(placed.map(r=>Number(r.t.final_place===1)))),...([1,2,3].map(p=>placed.length?placed.filter(r=>r.t.final_place===p).length:null)),placed.length?placed.filter(r=>r.t.final_place<=3).length:null];});}
const statHeaders=['AVG Finish','PPG','Win %','Playoff %','Title %','1st','2nd','3rd','Top 3'];

function boardModel(d){
 const valid=x=>Number.isInteger(Number(x))&&Number(x)>0,picks=d.picks||[];
 const slots=[...new Set([...Object.keys(d.slots||{}),...picks.map(p=>p.slot)].filter(valid).map(Number))].sort((a,b)=>a-b);
 const rounds=[...new Set([...Array.from({length:valid(d.rounds)?Math.min(Number(d.rounds),100):0},(_,i)=>i+1),...picks.map(p=>p.round).filter(valid).map(Number)])].sort((a,b)=>a-b);
 const cells=new Map();for(const p of picks){if(!valid(p.slot)||!valid(p.round))continue;const k=Number(p.round)+':'+Number(p.slot);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(p);}
 return {slots,rounds,cells,unplaced:picks.filter(p=>!valid(p.slot)||!valid(p.round))};
}
function draftFlow(d){
 const valid=x=>Number.isInteger(Number(x))&&Number(x)>0;
 const picks=(d.picks||[]).filter(p=>valid(p.pick)).sort((a,b)=>Number(a.pick)-Number(b.pick));
 const counts=new Map(),arrows=new Map(),rounds=new Map(),byRound=new Map();
 for(const p of picks){
  const n=Number(p.pick);counts.set(n,(counts.get(n)||0)+1);
  if(!valid(p.round)||!valid(p.slot))continue;
  const r=Number(p.round);if(!byRound.has(r))byRound.set(r,[]);byRound.get(r).push(p);
 }
 for(const [r,entries] of byRound){
  const signs=entries.slice(1).map((p,i)=>Math.sign(Number(p.slot)-Number(entries[i].slot)));
  if(signs.length&&signs.every(v=>v===1))rounds.set(r,1);
  else if(signs.length&&signs.every(v=>v===-1))rounds.set(r,-1);
 }
 for(let i=0;i<picks.length-1;i++){
  const a=picks[i],b=picks[i+1],n=Number(a.pick),next=Number(b.pick);
  if(counts.get(n)!==1||counts.get(next)!==1||next!==n+1||![a.slot,a.round,b.slot,b.round].every(valid))continue;
  const delta=Number(b.slot)-Number(a.slot),dr=Number(b.round)-Number(a.round);
  if(dr===0&&delta!==0)arrows.set(a,{glyph:delta>0?'→':'←',type:'straight',label:'Next pick: #'+next+' · Slot '+b.slot});
  else if(dr===1)arrows.set(a,{glyph:delta===0?'↓':delta>0?'↘':'↙',type:delta===0?'turn':'reset',label:'Next pick: #'+next+' · Round '+b.round+', Slot '+b.slot+(delta===0?' (round turn)':' (round reset)')});
 }
 // A reversal is evidenced by R1 forward, R2 backward and R3 backward;
 // do not infer a reversal from league type or incomplete pick order.
 const reversal=rounds.get(1)===1&&rounds.get(2)===-1&&rounds.get(3)===-1;
 return {arrows,rounds,reversal};
}
function flowArrow(info){
 const arrow=el('span',info.glyph);arrow.className='draft-flow-arrow flow-'+info.type;arrow.title=info.label;arrow.setAttribute('role','img');arrow.setAttribute('aria-label',info.label);return arrow;
}

function picker(picks){if(!picks.length||picks.some(p=>!p.manager_id))return null;const ids=[...new Set(picks.map(p=>p.manager_id))];return ids.length===1?ids[0]:null;}
let selectedDraft=null;
function pickGradeDetails(p){
 if(p.grade_score==null)return 'Not graded: insufficient historical data or unsupported position.';
 if(![3,4].includes(p.grade_version))return 'Retrospective grade '+p.grade;
 return 'Grade '+p.grade+' ('+fmt(p.grade_score)+') · '+(p.hit?'Hit':'Miss')+'\nFantasy points: '+fmt(p.points)+'\nPosition replacement points: '+fmt(p.replacement_value)+'\nActual utility: '+fmt(p.value)+' · Expected utility: '+fmt(p.expected_value)+'\nValue returned: '+pct(p.return_ratio)+'\nHindsight value rank: '+fmt(p.redraft_rank)+' · Original comparable rank: '+p.expected_rank+(p.low_output?'\nVery low production: automatic F / miss.':'')+'\nNext two rounds benchmark: '+fmt(p.local_opportunity_value)+' · Minimum value: '+fmt(p.minimum_value);
}

function draftHistory(s){
 const entries=s.flatMap(s=>s.drafts.map(d=>({s,d})));if(!entries.length){note('No drafts available.');return;}
 const select=el('select');select.setAttribute('aria-label','Historical draft');for(const {s,d} of entries){const o=el('option',s.year+' · '+d.type+' · '+d.status);o.value=d.id;select.append(o);}if(entries.some(x=>x.d.id===selectedDraft))select.value=selectedDraft;$('content').append(select);
 const panel=el('div');$('content').append(panel);
 const draw=()=>{selectedDraft=select.value;panel.replaceChildren();const {s,d}=entries.find(x=>x.d.id===selectedDraft)||entries[0],m=boardModel(d),flow=draftFlow(d);
 panel.append(el('h2',s.year+' Draft Board'));const legend=el('div');legend.className='legend';for(const p of displayPositions){const n=el('span',p);n.className=posClass(p);legend.append(n);}if(flow.reversal){const tag=el('span','Third-Round Reversal');tag.className='draft-reversal-tag';legend.append(tag);}panel.append(legend);const boardHelp=el('details');boardHelp.className='grading-info';boardHelp.append(el('summary','Draft board help'),el('p','Columns follow original draft slots. Corner arrows show the next recorded pick: ← or → within a round, ↓ for a same-slot turn, and ↙ or ↘ for a round reset. The round label shows its direction. Third-round reversals are identified from actual pick order. Pick grades use retrospective production relative to draft-slot opportunity. A low-output pick can receive F even in the last round. Select or hover a grade for details; on smaller screens swipe horizontally.'));panel.append(boardHelp);
 const supported=['snake','linear'].includes(d.type)&&m.slots.length&&m.rounds.length;
 if(supported){const scroll=el('div');scroll.className='board-scroll';scroll.tabIndex=0;const board=el('div');board.className='board';board.style.setProperty('--slots',m.slots.length);
 const corner=el('div','RD');corner.className='board-head';board.append(corner);
 for(const slot of m.slots){const rid=d.slots?.[String(slot)],id=d.slot_managers?.[String(slot)]||picker(d.picks.filter(p=>rid!=null&&Number(p.roster_id)===Number(rid)));const h=el('div');h.className='board-head';h.append(el('small','Slot '+slot),el('div',id?name(id):rid!=null?'Roster '+rid:'Slot '+slot));board.append(h);}
 for(const round of m.rounds){const h=el('div','R'+round);h.className='round-head';const direction=flow.rounds.get(round);if(direction){const a=el('span',direction>0?'→':'←');a.className='round-flow';a.title=direction>0?'Left to right':'Right to left';a.setAttribute('aria-label',a.title);h.append(a);}if(round===3&&flow.reversal){const tag=el('small','3RR');tag.className='round-reversal';tag.title='Third-round reversal';h.append(tag);}board.append(h);for(const slot of m.slots){const a=m.cells.get(round+':'+slot)||[];if(!a.length){const e=el('div','—');e.className='pick-card empty';board.append(e);continue;}const stack=el('div');stack.className='pick-stack';for(const p of a){const card=el('div');card.className='pick-card '+posClass(p.position);card.append(el('small','#'+(p.pick??'—')+' · '+(displayPos(p.position)||'—')),el('strong',p.player||'Unknown player'));if(p.grade){const g=el('button');g.type='button';g.className='pick-grade';const badge=el('span',p.grade);badge.className='pick-grade-mark '+gradeTone(p.grade);g.append(badge,el('span',fmt(p.points)+' pts'));g.title=pickGradeDetails(p);g.tabIndex=0;g.setAttribute('aria-label',g.title);g.onclick=e=>{e.stopPropagation();const open=card.querySelector('.pick-grade-details');if(open){open.remove();g.setAttribute('aria-expanded','false');return;}g.setAttribute('aria-expanded','true');const desc=el('div',pickGradeDetails(p));desc.className='pick-grade-details';desc.style.whiteSpace='pre-line';desc.style.fontSize='13px';card.append(desc);};g.setAttribute('aria-expanded','false');card.append(g);}const rid=d.slots?.[String(slot)];if(rid!=null&&p.roster_id!=null&&Number(rid)!==Number(p.roster_id))card.append(el('em','To: '+(p.manager_id?name(p.manager_id):'Roster '+p.roster_id)));const next=flow.arrows.get(p);if(next){card.classList.add('has-draft-flow');card.append(flowArrow(next));}stack.append(card);}board.append(stack);}}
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
   return {id,manager:name(id),status:archive.managers.find(m=>m.id===id)?.active?'Active':'Inactive',drafts:a.length,playoffs:outcomes.length?playoffs:null,playoffRate:outcomes.length?playoffs/outcomes.length:null,championships:places.length?titles:null,finish:mean(places.map(r=>r.finish)),grade:g.score,hit:g.hit,info:g,positions,outcomeCount:outcomes.length,finishCount:places.length,provisional:a.some(r=>!r.complete)};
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
 for(const v of ['All','Active','Inactive']){const o=el('option',v==='All'?'All managers':v);o.value=v;status.append(o);}
 status.value=managerStatus;label.append(status);filter.append(label);
 const sortLabel=el('label','Sort by '),sort=el('select');sort.setAttribute('aria-label','Sort column');
 const dir=el('button');dir.type='button';dir.className='sort-direction';
 const columns=[
 {key:'manager',label:'Manager'},{key:'status',label:'Status'},
 ...(all?[{key:'drafts',label:'Drafts'},{key:'playoffs',label:'Playoffs'},{key:'playoffRate',label:'Playoff %',format:pct},{key:'championships',label:'Championships'}]:[{key:'playoffs',label:'Playoffs',format:v=>v==null?'—':v?'Yes':'No'}]),
 {key:'finish',label:all?'AVG Finish':'Finish',format:v=>fmt(v,all?1:0)},
 {key:'hit',label:'Hit Rate',format:pct},{key:'grade',label:'Grade',format:gradeLabel},
 ...displayPositions.slice(0,4).map(p=>({key:'pos-'+p,label:p,format:gradeLabel}))
 ];
 for(const c of columns){const o=el('option',c.label);o.value=c.key;sort.append(o);}
 if(!columns.some(c=>c.key===managerSort.key))managerSort={key:'manager',direction:1};
 sort.value=managerSort.key;sortLabel.append(sort);filter.append(sortLabel,dir);
 $('content').append(filter);
 const details=el('details');details.className='grading-info';details.append(el('summary','How Are Hit Rate and Grades Calculated?'));
 helpSection(details,'Hit Rate','A pick is a hit when it returns at least 85% of expected utility and exceeds the minimum production threshold. Zero or very low output (10% or less of positional replacement points) is a miss.');
 helpSection(details,'Expected Value','The benchmark blends hindsight draft-slot value, the upper quartile of available selections in the next two rounds, and a floor informed by productive undrafted players. Utility adjusts for positional replacement and credits useful backup production.');
 helpSection(details,'Pick Grades','Returning expected value earns A− (90). A 75% return earns about B−, a 130% return earns A, and a zero-output pick earns F. Very low production is capped at F, even in the last round.');
 helpSection(details,'Overall and Positional Grades','Earlier picks carry more weight (round to the power −0.75). At least 80% of eligible picks must be graded. Current-season results are provisional; all grades evaluate actual results rather than draft-day predictions.');
 helpSection(details,'Finishes and Playoffs','Playoff % uses known outcomes. AVG Finish and championships use completed seasons with known placements. Results on this page belong to the recorded drafter, not necessarily the season-long manager.');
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
    if(c.key==='status')td.replaceChildren(statusTag(v));if(c.key==='grade'||c.key.startsWith('pos-'))td.classList.add('grade-text',gradeTone(td.textContent)||'grade-neutral');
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


function seasonDraftOrder(s,resolveName=name){
 const teams=s.teams||[],drafts=(s.drafts||[]).filter(d=>d.status==='complete'&&['snake','linear'].includes(d.type));
 const d=drafts.length===1?drafts[0]:null;
 return teams.map(t=>{
  const rid=String(t.roster_id);
  const slots=d?Object.entries(d.slots||{}).filter(([slot,id])=>String(id)===rid&&Number.isInteger(Number(slot))&&Number(slot)>0):[];
  const picks=d?(d.picks||[]).filter(p=>String(p.roster_id)===rid&&Number.isFinite(Number(p.pick))&&Number(p.pick)>0).sort((a,b)=>Number(a.pick)-Number(b.pick)):[];
  const slot=slots.length===1?Number(slots[0][0]):null;
  const owner=t.confirmed_manager_id||t.inferred_manager_id;
  const draftOwner=slot!=null?d?.slot_managers?.[String(slot)]:null;
  const manager=owner||draftOwner||t.draft_manager_id;
  return {rid,slot,manager:manager?resolveName(manager):'Roster '+rid,ownership:owner?'season':manager?'draft':'unknown',
   finish:s.complete&&Number.isInteger(t.final_place)&&t.final_place>0?t.final_place:null,
   ppg:Number.isFinite(t.points)&&t.games>0?t.points/t.games:null,
   position:displayPos(picks[0]?.position),firstPlayer:picks[0]?.player||null};
 }).sort((a,b)=>(a.slot??Infinity)-(b.slot??Infinity)||Number(a.rid)-Number(b.rid));
}
function ordinal(n){if(!Number.isInteger(n))return '—';const m=n%100;return n+(m>=11&&m<=13?'th':({1:'st',2:'nd',3:'rd'}[n%10]||'th'));}
function homePosition(p){const b=el('span',p||'—');b.className='home-position '+posClass(p);return b;}
function finalistName(t){const id=t?.confirmed_manager_id||t?.inferred_manager_id;return t?(id?name(id):'Roster '+t.roster_id+' (unverified)'):'Pending';}
function rosterSlotLabel(slot){
 const raw=String(slot||'Starter');
 const key=raw.toUpperCase().replace(/[\s_-]/g,'');
 if(key==='SUPERFLEX')return 'SFLEX';
 return ({WRRBFLEX:'FLEX',RECFLEX:'FLEX',IDPFLEX:'FLEX'})[key]||raw;
}
function homeRosterList(players,bench=false){
 const list=el('div');list.className='home-roster-list';
 for(const p of players||[]){
  const row=el('div');row.className='home-player';
  const slot=homePosition(displayPos(p.position));slot.textContent=bench?(displayPos(p.position)||'BN'):rosterSlotLabel(p.slot);if(!bench){slot.title=slot.textContent==='SFLEX'?'Superflex':(p.slot||'Starter');slot.setAttribute('aria-label',slot.title);}
  const player=el('span',p.name||'Unknown player');player.className='home-player-name';
  const score=el('span',p.points==null?'—':fmt(p.points));score.className='home-player-score';
  row.append(slot,player,score);list.append(row);
 }
 return list;
}
function finalistCard(season,place){
 const matches=(season.teams||[]).filter(t=>t.final_place===place);
 const team=season.complete&&matches.length===1?matches[0]:null;
 const card=el('article');card.className='home-card finalist-card '+(place===1?'champion-card':'runner-card');
 const header=el('div');header.className='finalist-heading';
 const kicker=el('div',place===1?'LEAGUE CHAMPION':'RUNNER-UP');kicker.className='finalist-label';
 header.append(kicker,el('h3',season.complete?(team?finalistName(team):'Unverified'):'Pending'));
 const metrics=el('div');metrics.className='finalist-metrics';
 const score=el('div');score.append(el('small','Final Score'),el('strong',team?.final_lineup?.points==null?'—':fmt(team.final_lineup.points)));metrics.append(score);
 header.append(metrics);card.append(header);
 if(!team){card.append(el('p',season.complete?'Final placement is not confirmed.':'Finalists will appear when the season is complete.'));return card;}
 const lineup=team.final_lineup;
 if(!lineup){card.append(el('p','Historical championship lineup unavailable.'));return card;}
 const title=el('div','Week '+lineup.week+' · Starting Roster');title.className='home-roster-title';card.append(title,homeRosterList(lineup.starters));
 if(lineup.bench?.length){const details=el('details');details.className='home-bench';details.append(el('summary','Bench ('+lineup.bench.length+')'),homeRosterList(lineup.bench,true));card.append(details);}
 return card;
}
function homeDraftCard(season){
 const card=el('article');card.className='home-card home-draft-card';
 const head=el('div');head.className='home-card-heading';head.append(el('h3','Draft Order'),el('p','Original draft slot · Regular-season PPG'));card.append(head);
 const rows=seasonDraftOrder(season);
 const wrap=el('div');wrap.className='home-draft-wrap';
 const table=el('table'),thead=el('thead'),hr=el('tr'),body=el('tbody');
 ['Pick','Manager','Finish','First Pos.','PPG'].forEach(label=>{const th=el('th',label);th.scope='col';hr.append(th);});thead.append(hr);table.append(thead,body);wrap.append(table);card.append(wrap);
 for(const r of rows){
  const tr=el('tr');if(r.finish===1)tr.className='home-first';else if(r.finish===2)tr.className='home-second';
  const pick=el('td',r.slot??'—'),manager=el('td',r.manager),finish=el('td'),pos=el('td'),ppg=el('td',fmt(r.ppg));
  manager.className='home-manager';if(r.ownership!=='season')manager.title='Draft attribution only; season ownership not confirmed.';
  if(r.finish!=null){const tag=el('span',ordinal(r.finish));tag.className='home-finish '+(r.finish<=3?'finish-'+r.finish:'');finish.append(tag);}else finish.textContent='—';
  const position=homePosition(r.position);if(r.firstPlayer)position.title=r.firstPlayer;pos.append(position);
  tr.append(pick,manager,finish,pos,ppg);body.append(tr);
 }
 if(!rows.length)card.append(el('p','Draft order is not available.'));
 return card;
}
let seasonJumpCleanup=null;
function seasonJumpVisible(bottom){return Number.isFinite(bottom)&&bottom<=0;}
function jumpToSeason(id){
 const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
 document.getElementById('home-season-'+id)?.scrollIntoView({behavior:reduced?'instant':'smooth',block:'start'});
}
function attachSeasonJump(anchor,seasons){
 const floating=el('div');floating.className='floating-season';floating.hidden=true;
 const button=el('button','Go to Season ▾');button.type='button';button.className='floating-season-toggle';button.setAttribute('aria-expanded','false');button.setAttribute('aria-controls','floating-season-options');
 const panel=el('div');panel.id='floating-season-options';panel.className='floating-season-options';panel.hidden=true;panel.setAttribute('role','group');panel.setAttribute('aria-label','Choose a season');
 const close=()=>{panel.hidden=true;button.setAttribute('aria-expanded','false');};
 for(const season of seasons){
  const choice=el('button',String(season.year));choice.type='button';
  choice.onclick=()=>{close();button.focus({preventScroll:true});jumpToSeason(season.id);};
  panel.append(choice);
 }
 button.onclick=()=>{if(panel.hidden){panel.hidden=false;button.setAttribute('aria-expanded','true');}else close();};
 floating.append(panel,button);$('content').append(floating);
 const update=()=>{const show=seasonJumpVisible(anchor.getBoundingClientRect().bottom);if(!show)close();floating.hidden=!show;};
 const outside=e=>{if(!floating.contains(e.target))close();};
 const escape=e=>{if(e.key==='Escape'&&!panel.hidden){close();button.focus({preventScroll:true});}};
 window.addEventListener('scroll',update,{passive:true});window.addEventListener('resize',update);
 document.addEventListener('click',outside);document.addEventListener('keydown',escape);
 const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(update):null;observer?.observe(anchor);
 seasonJumpCleanup=()=>{window.removeEventListener('scroll',update);window.removeEventListener('resize',update);document.removeEventListener('click',outside);document.removeEventListener('keydown',escape);observer?.disconnect();floating.remove();seasonJumpCleanup=null;};
 update();
}

function overviewTable(s){
 const c=$('content'),seasons=[...s].sort((a,b)=>b.year-a.year);
 const hero=el('section');hero.className='home-hero';
 const label=el('div','ACP FANTASY FOOTBALL');label.className='home-kicker';
 hero.append(label,el('h2','League History'),el('p','Draft strategy, final standings and championship rosters — season by season.'));
 const jump=el('div');jump.className='home-year-nav';
 for(const season of seasons){const button=el('button',String(season.year));button.type='button';button.onclick=()=>jumpToSeason(season.id);jump.append(button);}
 hero.append(jump);c.append(hero);
 for(const season of seasons){
  const section=el('section');section.className='home-season';section.id='home-season-'+season.id;
  const header=el('div');header.className='home-season-heading';
  const title=el('h2',season.year+' Season'),status=el('span',season.complete?'Completed':'In Progress');status.className='home-season-status '+(season.complete?'season-complete':'season-live');
  header.append(title,status);section.append(header);
  const grid=el('div');grid.className='home-season-grid';grid.append(homeDraftCard(season));
  if(season.complete){grid.append(finalistCard(season,1),finalistCard(season,2));}
  else{const pending=el('article');pending.className='home-card home-pending';pending.append(el('h3','Championship'),el('p','Final standings and championship rosters will appear when the season is complete.'));grid.append(pending);}
  section.append(grid);c.append(section);
 }
 if(seasons.length)attachSeasonJump(jump,seasons);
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
 const outcomes='AVG Finish and placement counts use completed seasons with known final placements. PPG and Win % use regular-season head-to-head results. Top 3 combines first, second and third place finishes.';
 table('Draft Slot',['Pick',...statHeaders],summarize(a,r=>r.slot),[['Draft Slot','The original draft position assigned to each team.'],['Metrics',outcomes]]);
 table('First Two Picks — AVG Finish',['First Two Picks',...statHeaders],summarize(a,r=>r.pos(1)&&r.pos(2)?displayPos(r.pos(1))+' – '+displayPos(r.pos(2)):null),[['Opening Strategy','Compares position groups taken in rounds 1 and 2, in order. RB–WR and WR–RB are separate strategies.'],['Metrics',outcomes]]);
 const h=el('h2','Position by Round');$('content').append(h);help([['Rounds 2–5','Compare teams that selected each position in the chosen early round. Late-round depth picks are excluded from this view.'],['Metrics',outcomes]]);
 const label=el('label','Round '),select=el('select');const max=5;for(let i=2;i<=max;i++){const o=el('option',String(i));o.value=String(i);select.append(o);}if(selectedRound>max)selectedRound=2;select.value=String(selectedRound);label.append(select);$('content').append(label);const anchor=el('div');$('content').append(anchor);
 const update=()=>{selectedRound=Number(select.value);if(anchor.nextSibling)anchor.nextSibling.remove();const c=$('content');table(null,['Position',...statHeaders],summarize(a,r=>displayPos(r.pos(selectedRound))));const node=c.lastChild;anchor.after(node);};select.onchange=update;update();
 table('First Position Group Drafted',['Position',...statHeaders],summarize(a,r=>positionOrder(r)), [['First Position','The first core position selected in the draft.'],['Metrics',outcomes]]);
 table('Last Position Group Drafted',['Position',...statHeaders],summarize(a,r=>positionOrder(r,true)), [['Last Position','The last of QB, RB, WR and TE to be selected for the first time, not the final pick. Teams that never drafted all four core positions are excluded.'],['Example','RB, WR, QB, TE means TE was the last position addressed.'],['Metrics',outcomes]]);
}

function earningsLedger(seasons,schedules){
 const ledger=new Map();
 for(const s of seasons){
  const terms=schedules?.[String(s.year)];
  if(!terms||!Number.isFinite(terms.buy_in)||terms.buy_in<0)continue;
  const prizes=terms.prizes||{};
  const paidRanks=Object.keys(prizes).filter(k=>Number(prizes[k])>0).map(Number);
  const teams=s.teams||[];
  // An unknown non-prize finish is safe to settle only when every paying
  // place has a unique recorded roster. Never guess the winner of a payout.
  const rankCount=rank=>teams.filter(t=>t.final_place===rank).length;
  const allPaidKnown=paidRanks.every(rank=>rankCount(rank)===1);
  for(const t of teams){
   const id=t.confirmed_manager_id||t.inferred_manager_id;
   if(!id)continue;
   // Count a season entry once, not once per game or draft.
   if(!s.complete&&!(t.games>0||(s.drafts||[]).some(d=>d.status==='complete'&&(d.picks||[]).some(p=>Number(p.roster_id)===Number(t.roster_id)))))continue;
   if(!ledger.has(id))ledger.set(id,{amount:0,buyIns:0,prizes:0,entries:0,pending:0,unsettled:0,provisional:0});
   const e=ledger.get(id);e.entries++;e.buyIns+=terms.buy_in;e.amount-=terms.buy_in;
   if(!t.confirmed_manager_id)e.provisional++;
   if(!s.complete){e.pending++;continue;}
   const rank=t.final_place;
   if(Number.isInteger(rank)&&rank>0&&paidRanks.includes(rank)&&rankCount(rank)===1){
    const prize=Number(prizes[String(rank)]);e.prizes+=prize;e.amount+=prize;
   }else if(Number.isInteger(rank)&&rank>0&&!paidRanks.includes(rank)){
    // Recorded non-prize finish, no payout.
   }else if(rank==null&&allPaidKnown){
    // Every paying rank belongs to another roster.
   }else {e.unsettled++;}
  }
 }
 return ledger;
}
function formatEarnings(amount){
 if(!Number.isFinite(amount))return '—';
 const value=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2,minimumFractionDigits:0}).format(Math.abs(amount));
 return (amount>0?'+':amount<0?'−':'')+value;
}
function earningsText(e){
 if(!e)return 'No attributable season with a configured buy-in.';
 return 'Net earnings ('+(e.amount>0?'profit':e.amount<0?'loss':'break-even')+'): '+displayEarnings(e.amount)+'. Prizes: '+displayEarnings(e.prizes)+'. Buy-ins: '+displayEarnings(e.buyIns)+'. '+e.entries+' season entries.'+
  (e.pending?' '+e.pending+' ongoing season(s); prize pending.':'')+
  (e.unsettled?' '+e.unsettled+' historical payout(s) unresolved.':'')+
  (e.provisional?' '+e.provisional+' season(s) use provisional ownership.':'');
}
function displayEarnings(amount){return Number.isFinite(amount)?formatEarnings(Math.abs(amount)).replace(/^\+/,''):'—';}
function earningsCell(e){
 const span=el('span',displayEarnings(e?.amount));span.className='earnings-value '+(!e||e.amount===0?'earnings-neutral':e.amount>0?'earnings-positive':'earnings-negative');
 span.title=earningsText(e);span.tabIndex=0;span.setAttribute('aria-label',span.title);
 if(e?.pending||e?.unsettled){const mark=el('span',' *');mark.className='earnings-pending';mark.setAttribute('aria-hidden','true');span.append(mark);}
 return span;
}

function rankingRows(seasons,managers,schedules={}){
 const earnings=earningsLedger(seasons,schedules);
 const games=new Map(),finishes=new Map(),participation=new Map();
 const addSeason=(id,key)=>{if(!participation.has(id))participation.set(id,new Set());participation.get(id).add(key);};
 for(const [index,s] of seasons.entries()){
  const key=String(s.id??s.year??index);
  for(const g of s.games||[]){if(!g.manager_id)continue;addSeason(g.manager_id,key);if(!games.has(g.manager_id))games.set(g.manager_id,[]);games.get(g.manager_id).push(g);}
  for(const t of s.teams||[]){
   const id=t.confirmed_manager_id||t.inferred_manager_id;
   if(!id)continue;
   const played=s.complete||t.games>0||(s.drafts||[]).some(d=>d.status==='complete'&&(d.picks||[]).some(p=>Number(p.roster_id)===Number(t.roster_id)));
   if(played)addSeason(id,key);
   if(!s.complete||!Number.isInteger(t.final_place)||t.final_place<1)continue;
   if(!finishes.has(id))finishes.set(id,[]);finishes.get(id).push(t.final_place);
  }
 }
 return managers.filter(m=>participation.has(m.id)||earnings.has(m.id)).map(m=>{
  const g=games.get(m.id)||[],p=finishes.get(m.id)||[],w=g.filter(x=>x.result==='W').length,l=g.filter(x=>x.result==='L').length,t=g.length-w-l;
  const counts=[1,2,3].map(n=>p.length?p.filter(v=>v===n).length:null);
  return {m,g,w,l,t,seasons:participation.get(m.id)?.size??0,rate:g.length?(w+.5*t)/g.length:null,totalPF:g.length?g.reduce((sum,x)=>sum+x.points,0):null,ppg:mean(g.map(x=>x.points)),counts,top3:p.length?p.filter(v=>v<=3).length:null,avgPlacement:mean(p)};
 }).sort((a,b)=>(b.rate??-1)-(a.rate??-1)||b.g.length-a.g.length).map(r=>[r.m.name,r.m.active?'Active':'Inactive',r.seasons,r.g.length?r.w:null,r.g.length?r.l:null,r.g.length?r.t:null,pct(r.rate),fmt(r.totalPF,2),fmt(r.ppg),...r.counts,r.top3,fmt(r.avgPlacement),earnings.get(r.m.id)||null]);
}
function rankingsPage(s){
 table($('season').value==='all'?'Career Standings':'Season Standings',['Manager','Status','Seasons','W','L','T','Win %','Total PF','PPG','1st','2nd','3rd','Top 3','AVG Placement','Earnings'],rankingRows(s,archive.managers,archive.payouts),[
 ['Seasons','Distinct league seasons with attributable participation, including an ongoing season. Each season counts once even if a manager has multiple attributed games or rosters. The season filter applies to this count.'],
 ['Records','Regular-season head-to-head games, including confirmed and provisional ownership assignments. Total PF is the cumulative points scored across the selected regular-season games, and PPG is their mean. Select All seasons for career totals; playoff points and unresolved ownership weeks are excluded.'],
 ['Placements','Counts use completed seasons and known final placements, attributed only where the season-long manager is verified or provisionally inferred. Unresolved ownership and unfinished seasons show no placement. Top 3 combines first, second and third. AVG Placement is the arithmetic mean of known completed final finishes; lower is better. An ongoing season or unknown finish does not count toward the average. For example, finishes of 1st, 4th and 7th produce an AVG Placement of 4.0.'],
 ['Status','Active or Inactive describes membership in the latest league season, not the selected historical season.'],
 ['Earnings','Net prizes minus buy-ins for attributable season entries. Green indicates profit, red indicates loss, and neutral indicates break-even. The displayed amount has no sign; sorting and the accessible breakdown retain the actual signed net value. Select a season for that year alone or All seasons for career earnings. Ownership can be provisional; unresolved transfers are not assigned. These are calculated league results, not verified cash transactions.'],
 ['Pending Payouts','An asterisk means an ongoing season or unresolved historical payout is included: the buy-in is charged but no unconfirmed prize is credited. Focus or hover over the amount for a breakdown.'],
 ['Payout Schedule','2022: $20 entry; $165 / $55 / $20. 2023–2024: $30 entry; $220 / $110 / $30. 2025–2026: $30 entry; $230 / $130 / $0 (third inferred from the full prize pool).']
 ]);
}

function playerRankingRows(seasons){
 const players=new Map();
 const counted=new Set();
 let available=0,expected=0;
 for(const [index,s] of [...seasons].sort((a,b)=>a.year-b.year).entries()){
  if(!s.complete)continue;
  const seasonKey=String(s.id??s.year??index);
  for(const place of [1,2]){
   const finalistKey=seasonKey+':'+place;
   if(counted.has(finalistKey))continue;
   counted.add(finalistKey);expected++;
   const teams=(s.teams||[]).filter(t=>t.final_place===place);
   if(teams.length!==1||!Array.isArray(teams[0].final_lineup?.starters)||!teams[0].final_lineup.starters.length)continue;
   available++;
   const seen=new Set();
   for(const p of teams[0].final_lineup.starters){
    const id=String(p.id??'').trim();
    if(!id||id==='0'||seen.has(id))continue;
    seen.add(id);
    if(!players.has(id))players.set(id,{id,name:p.name||'Player '+id,position:null,championships:0,runnersUp:0});
    const player=players.get(id);
    if(p.name&&p.name!=='Unknown player')player.name=p.name;
    if(p.position)player.position=displayPos(p.position);
    if(place===1)player.championships++;else player.runnersUp++;
   }
  }
 }
 const rows=[...players.values()].sort((a,b)=>b.championships-a.championships||b.runnersUp-a.runnersUp||a.name.localeCompare(b.name)||a.id.localeCompare(b.id)).map(p=>[p.name,p.position||'—',p.championships,p.runnersUp,p.championships+p.runnersUp]);
 return {rows,available,expected};
}
function finalistPositionRows(seasons){
 const groups=new Map(displayPositions.slice(0,4).map(pos=>[pos,new Map()]));
 const counted=new Set();
 let expected=0,ranked=0;
 for(const [index,s] of seasons.entries()){
  if(!s.complete)continue;
  const seasonKey=String(s.id??s.year??index);
  for(const place of [1,2]){
   const key=seasonKey+':'+place;
   if(counted.has(key))continue;counted.add(key);
   const teams=(s.teams||[]).filter(t=>t.final_place===place);
   if(teams.length!==1)continue;
   const seen=new Set();
   for(const p of teams[0].final_lineup?.starters||[]){
    const id=String(p.id??'').trim(),g=groups.get(p.position);
    if(!id||id==='0'||seen.has(id)||!g)continue;seen.add(id);
    expected++;
    if(!g.has(seasonKey))g.set(seasonKey,{year:s.year,champ:[],runner:[]});
    const rank=Number.isInteger(p.season_position_rank)&&p.season_position_rank>0?p.season_position_rank:null;
    if(rank!=null)ranked++;
    const entry={name:p.name||'Player '+id,rank};
    (place===1?g.get(seasonKey).champ:g.get(seasonKey).runner).push(entry);
   }
  }
 }
 const values=players=>players.filter(p=>p.rank!=null).map(p=>p.rank);
 const breakdown=[...groups].map(([pos,bySeason])=>{
  const seasons=[...bySeason.values()].sort((a,b)=>b.year-a.year).map(s=>{
   const champ=values(s.champ),runner=values(s.runner),all=[...champ,...runner];
   return {...s,champAvg:mean(champ),runnerAvg:mean(runner),overallAvg:mean(all),ranked:all.length};
  });
  const avg=key=>mean(seasons.map(s=>s[key]).filter(v=>v!=null));
  return {pos,seasons,champAvg:avg('champAvg'),runnerAvg:avg('runnerAvg'),overallAvg:avg('overallAvg'),ranked:seasons.reduce((sum,s)=>sum+s.ranked,0)};
 });
 return {expected,ranked,breakdown,rows:expected?breakdown.map(g=>[g.pos,fmt(g.champAvg),fmt(g.runnerAvg),fmt(g.overallAvg),g.ranked]):[]};
}
function positionRankBreakdown(result,target){
 const details=el('details');details.className='position-rank-breakdown';
 details.append(el('summary','View Seasonal Rank Breakdown'));
 for(const g of result.breakdown){
  if(!g.seasons.length)continue;
  const section=el('section');section.className='position-breakdown-group';
  const heading=el('h3');heading.append(homePosition(g.pos),el('span','Seasonal averages'));section.append(heading);
  for(const season of g.seasons){
   const item=el('details');item.className='position-breakdown-season';
   item.append(el('summary',String(season.year??'Season')+' · Champion '+fmt(season.champAvg)+' · Runner-Up '+fmt(season.runnerAvg)));
   for(const [label,players,avg] of [['Champion',season.champ,season.champAvg],['Runner-Up',season.runner,season.runnerAvg]]){
    const line=el('p');line.append(el('strong',label+' AVG: '+fmt(avg)));
    item.append(line);
    const list=el('ul');
    for(const p of players)list.append(el('li',p.name+' — '+(p.rank==null?'Rank unavailable':g.pos+p.rank)));
    if(players.length)item.append(list);else item.append(el('p','No eligible starters.'));
   }
   section.append(item);
  }
  details.append(section);
 }
 target.append(details);
}
function playerRankingsPage(s){
 const result=playerRankingRows(s),positions=finalistPositionRows(s),content=$('content');
 if(result.available<result.expected)note('Historical lineup coverage: '+result.available+' of '+result.expected+' finalist starting rosters available. Missing rosters are not counted.');
 const grid=el('div');grid.className='player-rankings-grid';
 const left=el('section');left.className='player-rankings-panel starter-rankings';
 const right=el('section');right.className='player-rankings-panel position-rankings';
 grid.append(left,right);content.append(grid);
 table('Championship Game Starters',['Player','Position','Championships','Runner-Up','Total Finals'],result.rows,[
 ['Championships and Runner-Up','Number of times each player appeared in the actual final matchup starting lineup of the champion or second-place team. Bench players and empty slots are excluded.'],
 ['Total Finals','Championships plus runner-up appearances. All completed seasons are included by default; use the season filter to view a single year. Players are matched by Sleeper player ID, not their names.'],
 ['Rankings','Initially ordered by championships, then runner-up appearances. Select any column heading to change the sort order. Unfinished seasons have no championship results.']
 ],left);
 table('AVG Position Rank',['Position','Champion AVG','Runner-Up AVG','Overall AVG','Starters'],positions.rows,[
 ['Season Rank','Players are ranked by total fantasy points over the league regular season, using that season’s scoring rules. All players with complete scoring data at the position are eligible, including undrafted players. This is not their rank in the championship week. Ties share the same rank.'],
 ['Example','If the champion starts RB2 and RB8, the champion RB AVG is 5.0. A lower rank is better. FLEX and SFLEX starters count toward their actual NFL position.'],
 ['Across Seasons','First average the positional ranks of each finalist’s starters within each season. Then average the seasonal averages equally, regardless of how many starters each season has. Overall AVG uses the combined finalist starters within each season before averaging the seasons. Starters counts ranked appearances. Missing ranks are excluded.']
 ],right);
 if(positions.expected){const coverage=el('p',positions.ranked+' of '+positions.expected+' eligible starter appearances ranked'+(positions.ranked<positions.expected?' · Missing historical ranks excluded.':'.'));coverage.className='position-rank-coverage';right.append(coverage);positionRankBreakdown(positions,right);}
}


function render(){if(seasonJumpCleanup)seasonJumpCleanup();const isOverview=page==='overview';$('filters').hidden=isOverview;const s=isOverview?archive.seasons:archive.seasons.filter(x=>$('season').value==='all'||x.id===$('season').value);const status=$('status');if(isOverview)$('content').after(status);else $('filters').before(status);$('content').replaceChildren();$('heading').textContent={overview:'Overview',strategy:'Draft Stats',drafts:'Draft History','manager-drafts':'Manager Drafts',managers:'Manager Rankings',players:'Player Rankings',review:'Ownership Review'}[page];document.querySelectorAll('nav [data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===page));$('draft-toggle').classList.toggle('active',['drafts','strategy','manager-drafts'].includes(page));
if(!s.length){note('No league data imported yet. Run the GitHub Actions refresh to populate the archive.');return;}
if(page==='overview')overviewTable(s);
if(page==='strategy')strategyPage(s);
if(page==='drafts')draftHistory(s);
if(page==='manager-drafts')managerDrafts(s);
if(page==='managers')rankingsPage(s);
if(page==='players')playerRankingsPage(s);
if(page==='review'){help('Provide the actual manager and inclusive week range for each roster. The reported owner is an API snapshot, and a draft picker is evidence only. Matching draft and snapshot owner weeks are provisional; conflicting or unknown ownership stays excluded. Confirm or correct these assignments to finalize career statistics.');table('Season ownership evidence',['Year','Roster','Reported owner','Draft pickers','Verified weeks','Provisional weeks','Recorded games','Review status'],s.flatMap(x=>x.teams.map(t=>[x.year,t.roster_id,name(t.snapshot_owner_id),[...new Set(x.drafts.flatMap(d=>d.picks.filter(p=>p.roster_id===t.roster_id&&p.manager_id).map(p=>name(p.manager_id))))].join(', ')||'—',t.ownership_verified_weeks,t.ownership_inferred_weeks||0,t.games,t.ownership_status])));}}
if(typeof module!=='undefined'&&module.exports)module.exports={gradeInfo,compareValues,displayPos,managerRecords,summarize,championshipRows,positionOrder,sortCell,pickGradeDetails,rankingRows,earningsLedger,formatEarnings,displayEarnings,seasonDraftOrder,ordinal,rosterSlotLabel,seasonJumpVisible,playerRankingRows,finalistPositionRows,draftFlow};
if(typeof document!=='undefined'){
const toggle=$('draft-toggle'),menu=$('draft-menu');function closeMenu(){menu.hidden=true;toggle.setAttribute('aria-expanded','false');}toggle.onclick=()=>{menu.hidden=!menu.hidden;toggle.setAttribute('aria-expanded',String(!menu.hidden));};document.addEventListener('click',e=>{if(!e.target.closest('.dropdown'))closeMenu();});document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeMenu();toggle.focus();}});document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>{page=b.dataset.page;closeMenu();render();window.scrollTo({top:0,behavior:'instant'});});$('season').onchange=render;fetch('data/archive-v15.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Updated archive unavailable; reload the page.');return r.json();}).then(d=>{if(!d.payouts||!Object.keys(d.payouts).length)throw Error('Archive payout data unavailable; reload the updated page.');archive=d;for(const s of d.seasons){const o=el('option',s.year);o.value=s.id;$('season').append(o);}$('status').textContent=d.updated?'Data refreshed '+new Date(d.updated).toLocaleString():'Awaiting first data import';render();}).catch(e=>{$('status').textContent=e.message;render();});

}
