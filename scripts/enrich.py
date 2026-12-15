"""Conservative ownership reconciliation and retrospective positional draft value."""
from collections import defaultdict, Counter
from math import isfinite
from statistics import mean, median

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

def percentile(values,fraction):
    if not values:return 0.0
    values=sorted(values)
    i=(len(values)-1)*fraction
    low=int(i)
    return values[low]+(values[min(low+1,len(values)-1)]-values[low])*(i-low)

def player_utility(points,baseline,common):
    # A below-replacement player still has some backup value, but never
    # benefits merely because their position has a smaller negative VOR.
    points=max(0,points);baseline=max(1,baseline)
    return max(0,points-baseline)+.25*common*min(1,points/baseline)

def return_score(ratio):
    # V4: expected hindsight value earns A-, not B-. Partial returns use
    # a concave curve; zero remains F. Hit classification is unchanged.
    if ratio<=1:return round(45+45*max(0,ratio)**.70,1)
    return round(min(100,90+18*(ratio-1)),1)

def grade_picks(d, weekly, weeks, team_count=12, roster_positions=None, catalog=None):
    picks=d['picks']
    for p in picks:
        pid=p['player_id']; vals=[w[pid] for w in weekly if pid in w]
        p.update(scored_weeks=len(vals),points=round(sum(vals),2) if len(vals)==weeks and weeks else None,grade_score=None,grade=None,hit=None)
    eligible=[p for p in picks if p.get('position') in CORE and p.get('pick') and p.get('points') is not None]
    core=[p for p in picks if p.get('position') in CORE and p.get('pick')]
    if not core or len(eligible)/len(core)<.8:return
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
        if values:baseline[pos]=max(1,values[min(len(values),ranks[pos])-1])
    if not baseline:return
    common=median(baseline.values())
    for p in eligible:
        b=baseline.get(p['position'],common)
        p['value']=round(player_utility(p['points'],b,common),4)
    ordered=sorted(eligible,key=lambda p:p['pick'])
    values=sorted([p['value'] for p in ordered],reverse=True)
    drafted={p['player_id'] for p in picks}
    # Productive undrafted players were available throughout the draft.
    # Use the median of the top two rounds' worth, not the single best
    # hindsight waiver find. Exclude nonpositive production.
    undrafted=sorted((player_utility(v,baseline[posmap[pid]],common) for pid,v in totals.items() if pid not in drafted and posmap.get(pid) in baseline and v>0),reverse=True)
    waiver=median(undrafted[:max(1,2*team_count)]) if undrafted else 0.0
    floor=max(1,.15*common,.5*waiver)
    for rank,p in enumerate(ordered,1):
        actual=mean(i+1 for i,v in enumerate(values) if v==p['value'])
        ideal=values[rank-1]
        # Actual later picks in the next two rounds are known alternatives.
        # Their upper quartile is robust to an isolated breakout.
        alternatives=[q['value'] for q in ordered[rank:] if q['pick']<=p['pick']+2*team_count]
        local=percentile(alternatives,.75) if alternatives else None
        expected=max(floor,.65*ideal+.35*local if local is not None else ideal)
        ratio=p['value']/expected
        b=baseline.get(p['position'],common)
        # Extremely low total output is always an individual miss, even
        # when nearly every player selected around the pick also busts.
        low_output=p['points']<=.10*b
        score=return_score(ratio)
        if low_output:score=min(score,59.0)
        hit=ratio>=.85 and not low_output
        p.update(redraft_rank=round(actual,1),expected_rank=rank,rank_delta=round(rank-actual,1),
                 expected_value=round(expected,2),ideal_value=round(ideal,2),
                 local_opportunity_value=round(local,2) if local is not None else None,
                 undrafted_reference=round(waiver,2),minimum_value=round(floor,2),
                 replacement_value=round(b,2),return_ratio=round(ratio,3),
                 grade_score=score,grade=letter(score),hit=hit,
                 low_output=low_output,grade_version=4)

def grade_weight(round_no):
    return 1/max(1,round_no or 1)**.75

def aggregate(picks):
    picks=[p for p in picks if p.get('position') in CORE]
    graded=[p for p in picks if p.get('grade_score') is not None]
    n=len(graded);total=len(picks)
    score=None
    if n and n/total>=.8:
        weights=[grade_weight(p.get('round')) for p in graded]
        score=round(sum(p['grade_score']*w for p,w in zip(graded,weights))/sum(weights),1)
    return dict(score=score,grade=letter(score),graded=n,total=total,hit_rate=sum(bool(p['hit']) for p in graded)/n if n else None)


def final_lineup(s,fetch,catalog):
    if not s.get('complete'):return
    winners=[t for t in s['teams'] if t.get('final_place')==1]
    runners=[t for t in s['teams'] if t.get('final_place')==2]
    if len(winners)!=1:return
    finalists=winners+(runners if len(runners)==1 else [])
    slots=[v for v in s.get('roster_positions',[]) if v not in ('BN','IR','TAXI')]
    picks={p['player_id']:p for d in s['drafts'] for p in d['picks']}
    end=min(18,s.get('final_week') or 18)
    for week in range(end,s['last_week'],-1):
        rows=fetch(f"league/{s['id']}/matchups/{week}") or []
        found={}
        for t in finalists:
            row=next((r for r in rows if int(r['roster_id'])==t['roster_id'] and r.get('matchup_id') is not None and r.get('starters') and (r.get('players_points') or r.get('starters_points'))),None)
            if row is not None:found[t['roster_id']]=row
        if len(found)!=len(finalists):continue
        # When both finalists are known, require the same championship matchup.
        if len({r['matchup_id'] for r in found.values()})!=1:continue
        for t in finalists:
            row=found[t['roster_id']]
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
            t['final_lineup']=dict(week=week,matchup_id=row['matchup_id'],starters=starters,bench=bench,points=row.get('custom_points') if row.get('custom_points') is not None else row.get('points'))
        break

def finalist_position_ranks(s,weekly,validated_weeks,catalog):
    """Rank actual finalists' starters against the full scored positional pool."""
    if not s.get('complete'):return
    starters=[p for t in s['teams'] if t.get('final_place') in (1,2) for p in (t.get('final_lineup') or {}).get('starters',[]) if str(p.get('id') or '0')!='0']
    for p in starters:p['season_position_rank']=None;p['season_points']=None
    s['position_rank_weeks']=len(weekly)
    if not weekly or validated_weeks!=len(weekly):return
    ids=set.intersection(*(set(w) for w in weekly))
    posmap={str(pid):p.get('position') for pid,p in catalog.items() if isinstance(p,dict)}
    # Historical draft metadata and lineup position take priority over current catalog.
    for d in s['drafts']:
        for p in d['picks']:
            if p.get('position'):posmap[str(p['player_id'])]=p['position']
    for p in starters:
        if p.get('position'):posmap[str(p['id'])]=p['position']
    totals={pid:round(sum(w[pid] for w in weekly),2) for pid in ids}
    ranks={}
    for pos in CORE:
        pool=sorted((pid for pid in ids if posmap.get(pid)==pos),key=lambda pid:(-totals[pid],pid))
        previous=None
        rank=0
        for i,pid in enumerate(pool,1):
            if totals[pid]!=previous:rank=i;previous=totals[pid]
            ranks[pid]=rank
    for p in starters:
        pid=str(p['id'])
        if pid in ranks and p.get('position') in CORE:
            p['season_position_rank']=ranks[pid]
            p['season_points']=totals[pid]
    print(f"FINALIST RANKS {s['year']}: {sum(p['season_position_rank'] is not None for p in starters)}/{len(starters)} starting slots ranked across {len(weekly)} regular-season weeks")

def enrich(data, cfg, fetch):
    try:catalog=fetch('players/nfl') or {}
    except (OSError,ValueError):catalog={}
    if not isinstance(catalog,dict):catalog={}
    for s in data['seasons']:
        reconcile(s,cfg.get('assignments',[]))
        final_lineup(s,fetch,catalog)
        ids={p['player_id'] for d in s['drafts'] for p in d['picks'] if p.get('player_id')}
        ids.update(str(p['id']) for t in s['teams'] for p in (t.get('final_lineup') or {}).get('starters',[]) if str(p.get('id') or '0')!='0')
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
        finalist_position_ranks(s,weekly,trusted,catalog)
        for d in s['drafts']:
            if d['status']!='complete':continue
            grade_picks(d,weekly,len(weekly),s['team_count'],s.get('roster_positions'),catalog)
            d['grade_summary']=aggregate(d['picks'])
            d['team_grades']={}
            for rid in {p['roster_id'] for p in d['picks'] if p.get('roster_id')}:
                picks=[p for p in d['picks'] if p['roster_id']==rid]
                d['team_grades'][str(rid)]=dict(overall=aggregate(picks),positions={pos:aggregate([p for p in picks if p.get('position')==pos]) for pos in sorted({p['position'] for p in picks if p.get('position')})})
        scored=[p for d in s['drafts'] for p in d['picks'] if p.get('grade_score') is not None]
        low=[p for p in scored if p.get('low_output')]
        late=[p for p in scored if (p.get('round') or 0)>=12]
        print(f"GRADE AUDIT {s['year']}: low-output {len(low)}, low-output non-F {sum(p['grade']!='F' for p in low)}, late A-range {sum(p['grade'].startswith('A') for p in late)}/{len(late)}, late F {sum(p['grade']=='F' for p in late)}/{len(late)}, hit rate {mean(p['hit'] for p in scored) if scored else 0:.3f}")
        for p in scored:
            if any(x in p.get('player','').lower() for x in ('nicholas singleton','odell beckham')):
                print(f"PICK AUDIT {s['year']} {p['player']} pick {p['pick']} points {p['points']} grade {p['grade']} hit {p['hit']} return {p['return_ratio']}")
        print(f"{s['year']}: {len(s['games'])} team games; {sum(len(d['slots']) for d in s['drafts'])} mapped slots; {sum(g.get('ownership_source')=='inferred' for g in s['games'])} inferred owner weeks; {trusted}/{len(weekly)} validated stat weeks; {sum(p.get('grade_score') is not None for d in s['drafts'] for p in d['picks'])}/{sum(len(d['picks']) for d in s['drafts'])} graded picks")
    return data
