"""Conservative ownership reconciliation and retrospective positional draft value."""
from collections import defaultdict, Counter
from math import sqrt, isfinite
from statistics import mean

def draft_slots(d):
    slots=dict(d.get('slots') or {})
    claimed=set(slots.values())
    candidates={}
    for p in d['picks']:
        if p.get('slot') and p.get('roster_id'):
            candidates.setdefault(str(p['slot']),set()).add(p['roster_id'])
    counts=Counter(next(iter(v)) for k,v in candidates.items() if k not in slots and len(v)==1)
    for k,v in candidates.items():
        if k not in slots and len(v)==1:
            rid=next(iter(v))
            if rid not in claimed and counts[rid]==1:
                slots[k]=rid
                claimed.add(rid)
    return slots

def reconcile(s,assignments):
    for d in s['drafts']:
        d['slots']=draft_slots(d)
        d['slot_managers']={}
        for slot,rid in d['slots'].items():
            picks=[p for p in d['picks'] if p.get('roster_id')==rid]
            ids={p.get('manager_id') for p in picks}
            if len(ids)==1 and None not in ids:
                d['slot_managers'][slot]=next(iter(ids))
    for t in s['teams']:
        rid=t['roster_id']
        ids={p['manager_id'] for d in s['drafts'] for p in d['picks'] if p.get('roster_id')==rid and p.get('manager_id')}
        draft_id=next(iter(ids)) if len(ids)==1 else None
        t['draft_manager_id']=draft_id
        explicit=any(str(a['league_id'])==s['id'] and int(a['roster_id'])==rid for a in assignments)
        inferred=draft_id if not explicit and draft_id and draft_id==t.get('snapshot_owner_id') else None
        games=[g for g in s['games'] if g['roster_id']==rid]
        for g in games:
            if g.get('manager_id'):
                g['ownership_source']='verified'
            elif inferred:
                g['manager_id']=inferred
                g['ownership_source']='inferred'
            else:
                g['ownership_source']='unresolved'
        t['inferred_manager_id']=inferred
        t['ownership_inferred_weeks']=sum(g['ownership_source']=='inferred' for g in games)
        t['ownership_status']='Manual review' if explicit else 'Agreement (provisional)' if inferred else 'Needs review'

def numeric(x):
    return isinstance(x,(int,float)) and not isinstance(x,bool) and isfinite(x)

def observed_points(rows):
    points={}
    conflicts=set()
    for row in rows:
        for pid,val in (row.get('players_points') or {}).items():
            if not numeric(val): continue
            pid=str(pid)
            if pid in points and abs(points[pid]-val)>.02: conflicts.add(pid)
            points[pid]=float(val)
        for pid,val in zip(row.get('starters') or [],row.get('starters_points') or []):
            if str(pid)=='0' or not numeric(val): continue
            pid=str(pid)
            if pid in points and abs(points[pid]-val)>.02: conflicts.add(pid)
            points[pid]=float(val)
    return {k:v for k,v in points.items() if k not in conflicts}

def score_stats(raw,scoring):
    if not isinstance(raw,dict) or not scoring: return {}
    out={}
    for pid,stats in raw.items():
        if not isinstance(stats,dict):continue
        stats=stats.get('stats',stats)
        if not isinstance(stats,dict):continue
        out[str(pid)]=round(sum(float(v)*float(stats.get(k,0)) for k,v in scoring.items() if numeric(v) and numeric(stats.get(k,0))),2)
    return out

def weekly_points(observed, feed, scoring, ids):
    predicted=score_stats(feed,scoring)
    overlap=[k for k in observed if k in predicted and abs(observed[k])>.01]
    agreement=sum(abs(observed[k]-predicted[k])<=.11 for k in overlap)/max(len(overlap),1)
    trusted=len(overlap)>=8 and agreement>=.95 and len(predicted)>=150
    # Exact league matchup scores take priority. Only accept full-feed stats
    # if calibrated against that week's actual league scores. No silent zero fill.
    result={pid:observed[pid] for pid in ids if pid in observed}
    if trusted:
        for pid in ids:
            if pid not in result and pid in predicted:result[pid]=predicted[pid]
    return result,trusted

def letter(score):
    if score is None:return None
    for lower,label in [(97,'A+'),(93,'A'),(90,'A-'),(87,'B+'),(83,'B'),(80,'B-'),(77,'C+'),(73,'C'),(70,'C-'),(67,'D+'),(63,'D'),(60,'D-')]:
        if score>=lower:return label
    return 'F'

def grade_picks(d, weekly, weeks):
    groups=defaultdict(list)
    for p in d['picks']:
        pid=p['player_id']
        vals=[w[pid] for w in weekly if pid in w]
        p['scored_weeks']=len(vals)
        p['points']=round(sum(vals),2) if len(vals)==weeks and weeks else None
        p['grade_score']=None
        p['grade']=None
        p['hit']=None
        if p.get('position') and p.get('pick') and p.get('player_id'):groups[p['position']].append(p)
    for pos,group in groups.items():
        eligible=[p for p in group if p['points'] is not None]
        if len(eligible)<3 or len(eligible)/len(group)<.8:continue
        expected=sorted(eligible,key=lambda p:p['pick'])
        totals=sorted([p['points'] for p in eligible],reverse=True)
        for rank,p in enumerate(expected,1):
            ranks=[i+1 for i,value in enumerate(totals) if value==p['points']]
            actual=mean(ranks)
            delta=rank-actual
            score=round(max(40,min(100,82+55*delta/(len(eligible)-1))),1)
            p.update(expected_position_rank=rank,actual_position_rank=actual,rank_delta=round(delta,1),grade_score=score,grade=letter(score),hit=actual<=rank)

def aggregate(picks):
    graded=[p for p in picks if p.get('grade_score') is not None]
    n=len(graded);total=len(picks)
    score=None
    if n and n/total>=.8:
        weights=[1/sqrt(max(1,p.get('round') or 1)) for p in graded]
        score=round(sum(p['grade_score']*w for p,w in zip(graded,weights))/sum(weights),1)
    return dict(score=score,grade=letter(score),graded=n,total=total,hit_rate=sum(bool(p['hit']) for p in graded)/n if n else None)

def enrich(data, cfg, fetch):
    for s in data['seasons']:
        reconcile(s,cfg.get('assignments',[]))
        ids={p['player_id'] for d in s['drafts'] for p in d['picks'] if p.get('player_id')}
        weekly=[]; trusted=0
        for week in range(1,s['last_week']+1):
            observed=observed_points(fetch(f"league/{s['id']}/matchups/{week}"))
            try:feed=fetch(f"stats/nfl/regular/{s['year']}/{week}")
            except (OSError,ValueError):feed={}
            values,ok=weekly_points(observed,feed,s['scoring'],ids)
            weekly.append(values);trusted+=int(ok)
        s['grading_weeks']=len(weekly);s['validated_feed_weeks']=trusted
        for d in s['drafts']:
            if d['status']!='complete':continue
            grade_picks(d,weekly,len(weekly))
            d['grade_summary']=aggregate(d['picks'])
            d['team_grades']={}
            for rid in {p['roster_id'] for p in d['picks'] if p.get('roster_id')}:
                picks=[p for p in d['picks'] if p['roster_id']==rid]
                d['team_grades'][str(rid)]=dict(overall=aggregate(picks),positions={pos:aggregate([p for p in picks if p.get('position')==pos]) for pos in sorted({p['position'] for p in picks if p.get('position')})})
        print(f"{s['year']}: {len(s['games'])} team games; {sum(len(d['slots']) for d in s['drafts'])} mapped slots; {sum(g.get('ownership_source')=='inferred' for g in s['games'])} inferred owner weeks; {trusted}/{len(weekly)} validated stat weeks; {sum(p.get('grade_score') is not None for d in s['drafts'] for p in d['picks'])}/{sum(len(d['picks']) for d in s['drafts'])} graded picks")
    return data
