"""Build a static archive from Sleeper's read-only API."""
import json, time, urllib.request, pathlib, datetime, collections
ROOT = pathlib.Path(__file__).resolve().parents[1]
BASE = 'https://api.sleeper.app/v1/'

def get(path):
    for attempt in range(3):
        try:
            with urllib.request.urlopen(BASE + path, timeout=35) as response:
                data = json.load(response)
            time.sleep(.12)
            return data
        except (OSError, ValueError):
            if attempt == 2: raise
            time.sleep(2 ** attempt)

def owner_at(assignments, league_id, roster_id, week):
    found = [a for a in assignments if str(a['league_id']) == str(league_id) and int(a['roster_id']) == roster_id and int(a['from_week']) <= week <= int(a['through_week'])]
    if len(found) > 1: raise ValueError(f'Overlapping ownership assignments: {league_id}/{roster_id}/{week}')
    return str(found[0]['manager_id']) if found else None

def finishes(brackets):
    ranks = {}
    playoff_ids={g[k] for g in (brackets[0] or []) for k in ('t1','t2','w','l') if isinstance(g.get(k),int)} if brackets else set()
    for index,bracket in enumerate(brackets):
        local_ids={g[k] for g in bracket or [] for k in ('t1','t2','w','l') if isinstance(g.get(k),int)}
        local_placements=[g['p'] for g in bracket or [] if isinstance(g.get('p'),int)]
        offset=len(playoff_ids) if index and local_placements and min(local_placements)<=len(playoff_ids) else 0
        # A toilet bracket advances losing teams; its terminal p=1 is the bottom pair.
        toilet=index>0 and any(g.get('p')==1 and any('l' in (g.get(k) or {}) for k in ('t1_from','t2_from')) for g in bracket or [])
        for game in bracket or []:
            p,w,l = game.get('p'),game.get('w'),game.get('l')
            if isinstance(p,int) and p>0 and w is not None and l is not None:
                if toilet and offset:
                    ranks[int(w)] = offset+len(local_ids)-p
                    ranks[int(l)] = offset+len(local_ids)-p+1
                else:
                    ranks[int(w)] = p+offset
                    ranks[int(l)] = p+1+offset
    return ranks

def week_results(rows):
    groups=collections.defaultdict(list)
    for r in rows:
        if r.get('matchup_id') is not None and r.get('points') is not None:
            groups[r['matchup_id']].append(r)
    out=[]
    for pair in groups.values():
        if len(pair)!=2: continue
        for a,b in (pair,pair[::-1]):
            p=float(a['custom_points'] if a.get('custom_points') is not None else a['points'])
            q=float(b['custom_points'] if b.get('custom_points') is not None else b['points'])
            out.append(dict(roster_id=int(a['roster_id']),opponent=int(b['roster_id']),points=p,against=q,result='W' if p>q else 'L' if p<q else 'T'))
    return out

def build(cfg,fetch=get):
    seasons,seen=[],set()
    pending=[str(cfg['league_id'])]+[str(x) for x in cfg.get('additional_league_ids',[])]
    state=fetch('state/nfl')
    names=dict(cfg.get('aliases',{})); assignments=cfg.get('assignments',[])
    for a in assignments: names.setdefault(str(a['manager_id']),str(a['manager_id']))
    active=set()
    while pending:
        lid=pending.pop(0)
        if not lid or lid in seen or lid=='0': continue
        seen.add(lid)
        league=fetch('league/'+lid)
        if not isinstance(league,dict) or not league.get('league_id'): raise ValueError('League not found: '+lid)
        if league.get('previous_league_id'): pending.append(str(league['previous_league_id']))
        year=int(league['season']); settings=league.get('settings',{}); completed=league.get('status')=='complete'
        users=fetch(f'league/{lid}/users'); rosters=fetch(f'league/{lid}/rosters')
        for u in users:
            names.setdefault(str(u['user_id']),u.get('display_name') or 'Unknown manager')
        if lid==str(cfg['league_id']): active.update(str(r['owner_id']) for r in rosters if r.get('owner_id'))
        reg_end=int(settings.get('playoff_week_start') or 15)-1
        last=min(reg_end,int(settings.get('last_scored_leg') or reg_end)) if completed else min(reg_end,max(0,int(state.get('week') or 1)-1),int(settings.get('last_scored_leg') or 0))
        if not completed and year!=int(state.get('season') or year): last=0
        regular=[]
        for w in range(1,last+1):
            for row in week_results(fetch(f'league/{lid}/matchups/{w}')):
                row['week']=w
                row['manager_id']=owner_at(assignments,lid,row['roster_id'],w)
                regular.append(row)
        brackets=[fetch(f'league/{lid}/{kind}_bracket') for kind in ('winners','losers')] if completed else [[],[]]
        final=finishes(brackets)
        playoff_ids={int(g[k]) for g in brackets[0] or [] for k in ('t1','t2','w','l') if isinstance(g.get(k),int)}
        drafts=[]
        for d in fetch(f'league/{lid}/drafts'):
            picks=[]; slots=d.get('slot_to_roster_id') or {}
            for p in fetch(f'draft/{d["draft_id"]}/picks'):
                m=p.get('metadata') or {}; slot=p.get('draft_slot'); rid=p.get('roster_id') or slots.get(str(slot)); uid=p.get('picked_by')
                if uid: names.setdefault(str(uid),str(uid))
                picks.append(dict(pick=p.get('pick_no'),round=p.get('round'),slot=slot,roster_id=int(rid) if rid else None,manager_id=str(uid) if uid else None,player_id=str(p.get('player_id') or ''),player=' '.join(filter(None,[m.get('first_name'),m.get('last_name')])) or str(p.get('player_id') or 'Unknown'),position=m.get('position')))
            drafts.append(dict(id=str(d['draft_id']),type=d.get('type'),status=d.get('status'),rounds=(d.get('settings') or {}).get('rounds'),picks=picks,slots={str(k):int(v) for k,v in slots.items()}))
        teams=[]
        for r in rosters:
            rid=int(r['roster_id']); uid=str(r['owner_id']) if r.get('owner_id') else None
            games=[g for g in regular if g['roster_id']==rid]; confirmed={g['manager_id'] for g in games if g['manager_id']}
            teams.append(dict(roster_id=rid,snapshot_owner_id=uid,confirmed_manager_id=next(iter(confirmed)) if len(confirmed)==1 and games and all(g['manager_id'] for g in games) else None,ownership_verified_weeks=sum(bool(g['manager_id']) for g in games),wins=sum(g['result']=='W' for g in games),losses=sum(g['result']=='L' for g in games),ties=sum(g['result']=='T' for g in games),points=round(sum(g['points'] for g in games),2),games=len(games),final_place=final.get(rid) if completed else None,playoffs=(rid in playoff_ids) if completed and playoff_ids else None))
        order=sorted(teams,key=lambda t:(-(t['wins']+.5*t['ties'])/max(t['games'],1),-t['points']))
        for i,t in enumerate(order): t['h2h_rank']=i+1 if t['games'] else None
        seasons.append(dict(id=lid,year=year,complete=completed,team_count=len(teams),last_week=last,final_week=int(settings.get('last_scored_leg') or 0),roster_positions=league.get('roster_positions',[]),scoring=league.get('scoring_settings',{}),median_match=bool(settings.get('league_average_match')),teams=teams,drafts=drafts,games=regular))
    seasons.sort(key=lambda s:s['year'],reverse=True)
    return dict(updated=datetime.datetime.now(datetime.timezone.utc).isoformat(),seasons=seasons,managers=[dict(id=k,name=v,active=k in active) for k,v in sorted(names.items())])

if __name__=='__main__':
    cfg=json.loads((ROOT/'config/ownership.json').read_text())
    from enrich import enrich
    data=enrich(build(cfg),cfg,get)
    data['payouts']=json.loads((ROOT/'config/payouts.json').read_text())
    path=ROOT/'site/data/archive.json';path.parent.mkdir(parents=True,exist_ok=True)
    payload=json.dumps(data,ensure_ascii=False,separators=(',',':'))
    for target in (path,path.with_name('archive-v10.json'),path.with_name('archive-v11.json'),path.with_name('archive-v15.json')):
        temp=target.with_suffix('.tmp');temp.write_text(payload);temp.replace(target)
    print('Imported',len(data['seasons']),'seasons')
