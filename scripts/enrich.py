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


CORE=('QB','RB','WR','TE')
def weekly_points(observed, feed, scoring, ids, known_ids=None):
    predicted=score_stats(feed,scoring)
    overlap=[k for k,v in observed.items() if abs(v)>.01]
    agreement=sum(k in predicted and abs(observed[k]-predicted[k])<=.11 for k in overlap)/max(len(overlap),1)
    trusted=len(overlap)>=8 and agreement>=.95 and len(predicted)>=150
    result={pid:observed[pid] for pid in ids if pid in observed}
    if trusted:
        for pid in ids:
            if pid not in result and pid in predicted:result[pid]=predicted[pid]
            # The completed weekly feed is sparse: known NFL players without a
            # stat row receive zero recorded production, including byes/inactive.
            # Never infer zero for an unknown ID or unvalidated week.
            elif pid not in result and known_ids is not None and pid in known_ids:result[pid]=0.0
    return result,trusted

def letter(score):
    if score is None:return None
    for lower,label in [(97,'A+'),(93,'A'),(90,'A-'),(87,'B+'),(83,'B'),(80,'B-'),(77,'C+'),(73,'C'),(70,'C-'),(67,'D+'),(63,'D'),(60,'D-')]:
        if score>=lower:return label
    return 'F'

def replacement_ranks(team_count,slots):
    # Base starters plus flex demand. Allocate flex to RB/WR/TE equally,
    # and superflex to QB. Replacement is the next player after demand.
    count=Counter(slots or ['QB','RB','RB','WR','WR','TE','FLEX'])
    flex=count['FLEX']+count['WRRB_FLEX']+count['REC_FLEX']
    return {pos:max(1,round(team_count*(count[pos]+(flex/3 if pos!='QB' else count['SUPER_FLEX']))))+1 for pos in CORE}

def grade_picks(d, weekly, weeks, team_count=12, roster_positions=None, catalog=None):
    picks=d['picks']
    for p in picks:
        pid=p['player_id']; vals=[w[pid] for w in weekly if pid in w]
        p.update(scored_weeks=len(vals),points=round(sum(vals),2) if len(vals)==weeks and weeks else None,grade_score=None,grade=None,hit=None)
    eligible=[p for p in picks if p.get('position') in CORE and p.get('pick') and p.get('points') is not None]
    core=[p for p in picks if p.get('position') in CORE and p.get('pick')]
    if not core or len(eligible)/len(core)<.8:return
    # Use the actual scored pool, including undrafted players when available.
    # If a replacement rank is not observed, use the last observed player and
    # expose the resulting benchmark as a limited pool.
    totals={}
    ids=set.intersection(*(set(w) for w in weekly)) if weekly else set()
    for pid in ids:totals[pid]=sum(w[pid] for w in weekly)
    posmap={p['player_id']:p.get('position') for p in picks}
    for pid in ids:
        if pid not in posmap:posmap[pid]=(catalog or {}).get(pid,{}).get('position')
    ranks=replacement_ranks(team_count,roster_positions)
    baseline={}
    for pos in CORE:
        values=sorted((v for pid,v in totals.items() if posmap.get(pid)==pos),reverse=True)
        if values:baseline[pos]=values[min(len(values),ranks[pos])-1]
    for p in eligible:p['value']=round(p['points']-baseline.get(p['position'],0),2)
    ordered=sorted(eligible,key=lambda p:p['pick'])
    redraft=sorted(eligible,key=lambda p:(-p['value'],p['pick']))
    values=[p['value'] for p in redraft]
    # Compare against a perfect-hindsight pool of drafted players; the
    # expected value is the value at the selection's observed draft rank.
    # Tolerance grows with draft depth and is at least one round.
    # Grades also consider point-value loss, rather than rank difference alone.
    spread=max(1,values[0]-values[-1])
    for rank,p in enumerate(ordered,1):
        actual=mean(i+1 for i,v in enumerate(values) if v==p['value'])
        expected=values[rank-1]
        tolerance=max(team_count,round(rank*.20))
        hit=actual<=rank+tolerance
        delta=rank-actual
        score=round(max(40,min(100,82+35*(p['value']-expected)/max(spread*.5,1)+30*delta/max(len(eligible)-1,1))),1)
        p.update(redraft_rank=round(actual,1),expected_rank=rank,rank_delta=round(delta,1),expected_value=round(expected,2),replacement_value=round(baseline.get(p['position'],0),2),grade_score=score,grade=letter(score),hit=hit,hit_tolerance=tolerance)

def aggregate(picks):
    graded=[p for p in picks if p.get('grade_score') is not None]
    n=len(graded);total=len(picks)
    score=None
    if n and n/total>=.8:
        weights=[1/sqrt(max(1,p.get('round') or 1)) for p in graded]
        score=round(sum(p['grade_score']*w for p,w in zip(graded,weights))/sum(weights),1)
    return dict(score=score,grade=letter(score),graded=n,total=total,hit_rate=sum(bool(p['hit']) for p in graded)/n if n else None)


def final_lineup(s,fetch,catalog):
    if not s.get('complete'):return
    winners=[t for t in s['teams'] if t.get('final_place')==1]
    if len(winners)!=1:return
    t=winners[0]
    slots=[v for v in s.get('roster_positions',[]) if v not in ('BN','IR','TAXI')]
    picks={p['player_id']:p for d in s['drafts'] for p in d['picks']}
    end=min(18,s.get('final_week') or 18)
    for week in range(end,s['last_week'],-1):
        rows=fetch(f"league/{s['id']}/matchups/{week}")
        row=next((r for r in rows if int(r['roster_id'])==t['roster_id'] and r.get('matchup_id') is not None and r.get('starters') and (r.get('players_points') or r.get('starters_points'))),None)
        if row is None:continue
        starter_ids=[str(p) for p in row['starters']]
        scores=row.get('starters_points') or []
        pointmap=row.get('players_points') or {}
        def player(pid,slot=None,index=None):
            meta=catalog.get(pid,{}) or {};p=picks.get(pid,{})
            title=meta.get('full_name') or ' '.join(filter(None,[meta.get('first_name'),meta.get('last_name')])) or p.get('player') or ('Empty' if pid=='0' else 'Player '+pid)
            value=scores[index] if index is not None and index<len(scores) else pointmap.get(pid)
            return dict(id=pid,name=title,position=meta.get('position') or p.get('position'),slot=slot,points=value if numeric(value) else None)
        starters=[player(pid,slots[i] if i<len(slots) else 'Starter '+str(i+1),i) for i,pid in enumerate(starter_ids)]
        bench=[player(str(pid),'BN') for pid in row.get('players') or [] if str(pid) not in starter_ids and str(pid)!='0']
        t['final_lineup']=dict(week=week,starters=starters,bench=bench,points=row.get('custom_points') if row.get('custom_points') is not None else row.get('points'))
        break

def enrich(data, cfg, fetch):
    try:catalog=fetch('players/nfl') or {}
    except (OSError,ValueError):catalog={}
    if not isinstance(catalog,dict):catalog={}
    for s in data['seasons']:
        reconcile(s,cfg.get('assignments',[]))
        ids={p['player_id'] for d in s['drafts'] for p in d['picks'] if p.get('player_id')}
        # Include all known fantasy-relevant players for the replacement pool.
        relevant={str(pid) for pid,p in catalog.items() if isinstance(p,dict) and p.get('position') in CORE}
        known=ids.intersection(catalog)
        weekly=[]; trusted=0
        for week in range(1,s['last_week']+1):
            observed=observed_points(fetch(f"league/{s['id']}/matchups/{week}"))
            try:feed=fetch(f"stats/nfl/regular/{s['year']}/{week}")
            except (OSError,ValueError):feed={}
            values,ok=weekly_points(observed,feed,s['scoring'],ids|relevant,known|relevant)
            weekly.append(values);trusted+=int(ok)
        s['grading_weeks']=len(weekly);s['validated_feed_weeks']=trusted
        final_lineup(s,fetch,catalog)
        for d in s['drafts']:
            if d['status']!='complete':continue
            grade_picks(d,weekly,len(weekly),s['team_count'],s.get('roster_positions'),catalog)
            d['grade_summary']=aggregate(d['picks'])
            d['team_grades']={}
            for rid in {p['roster_id'] for p in d['picks'] if p.get('roster_id')}:
                picks=[p for p in d['picks'] if p['roster_id']==rid]
                d['team_grades'][str(rid)]=dict(overall=aggregate(picks),positions={pos:aggregate([p for p in picks if p.get('position')==pos]) for pos in sorted({p['position'] for p in picks if p.get('position')})})
        print(f"{s['year']}: {len(s['games'])} team games; {sum(len(d['slots']) for d in s['drafts'])} mapped slots; {sum(g.get('ownership_source')=='inferred' for g in s['games'])} inferred owner weeks; {trusted}/{len(weekly)} validated stat weeks; {sum(p.get('grade_score') is not None for d in s['drafts'] for p in d['picks'])}/{sum(len(d['picks']) for d in s['drafts'])} graded picks")
    return data
