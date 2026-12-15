import unittest
from scripts.enrich import draft_slots,reconcile,grade_picks,aggregate,weekly_points,final_lineup,finalist_position_ranks,player_utility,return_score,grade_weight
from scripts.build import finishes
class EnrichmentTests(unittest.TestCase):
    def test_empty_mapping_and_owner(self):
        d={'slots':{},'picks':[{'slot':1,'roster_id':9,'manager_id':'old'},{'slot':1,'roster_id':9,'manager_id':'old'},{'slot':2,'roster_id':2,'manager_id':'new'}]}
        self.assertEqual(draft_slots(d),{'1':9,'2':2})
        s={'id':'x','drafts':[d],'teams':[{'roster_id':9,'snapshot_owner_id':'new'},{'roster_id':2,'snapshot_owner_id':'new'}],'games':[{'roster_id':9,'manager_id':None},{'roster_id':2,'manager_id':None}]}
        reconcile(s,[]);self.assertIsNone(s['games'][0]['manager_id']);self.assertEqual(s['games'][1]['manager_id'],'new');self.assertEqual(d['slot_managers']['1'],'old')
    def test_bracket_offset(self):
        self.assertEqual(finishes([[{'p':1,'w':1,'l':2}],[{'p':1,'w':3,'l':4}]]),{1:1,2:2,3:3,4:4})
    def test_grades_and_missing(self):
        picks=[{'player_id':str(i),'pick':i,'position':'RB','round':i} for i in range(1,5)]
        d={'picks':picks};grade_picks(d,[{'1':2,'2':8,'3':5,'4':12}],1,team_count=1)
        self.assertLess(picks[0]['grade_score'],picks[3]['grade_score'])
        self.assertFalse(picks[0]['hit']);self.assertTrue(picks[3]['hit'])
        self.assertIsNotNone(aggregate(picks)['score'])
        grade_picks(d,[{'1':2,'2':8,'3':5}],1,team_count=1);self.assertIsNone(aggregate(picks)['score'])
    def test_sparse_validated_feed(self):
        feed={str(i):{'rec':i} for i in range(1,201)}
        observed={str(i):i for i in range(1,20)}
        vals,ok=weekly_points(observed,feed,{'rec':1},{'1','999','unknown'},{'999'})
        self.assertTrue(ok);self.assertEqual(vals,{'1':1,'999':0.0})
        vals,ok=weekly_points({**observed,'missing_positive':5},feed,{'rec':1},{'999'},{'999'})
        self.assertTrue(ok) # one discrepancy is within 95% threshold
        vals,ok=weekly_points({**observed,'missing_positive':5,'missing_positive2':6},feed,{'rec':1},{'999'},{'999'})
        self.assertFalse(ok);self.assertNotIn('999',vals)
    def test_no_unknown_zero(self):
        vals,ok=weekly_points({'a':7},{},{'rec':1},{'a','b'});self.assertEqual(vals,{'a':7});self.assertFalse(ok)

    def test_final_lineup(self):
        season={'id':'x','complete':True,'last_week':14,'final_week':17,'roster_positions':['QB','FLEX','BN'],'teams':[{'roster_id':2,'final_place':1}],'drafts':[]}
        row={'roster_id':2,'matchup_id':1,'starters':['a','b'],'players':['a','b','c'],'starters_points':[10,20],'points':30}
        final_lineup(season,lambda path:[row],{'a':{'full_name':'A','position':'QB'}})
        l=season['teams'][0]['final_lineup'];self.assertEqual(l['week'],17);self.assertEqual(l['starters'][1]['slot'],'FLEX');self.assertEqual(l['bench'][0]['id'],'c')

    def test_zero_and_near_zero_do_not_become_late_round_hits(self):
        picks=[{'player_id':str(i),'pick':i,'round':(i+1)//2,'position':'RB' if i%2==0 else 'WR'} for i in range(1,13)]
        totals={'1':200,'2':190,'3':150,'4':140,'5':95,'6':90,'7':55,'8':60,'9':180,'10':55,'11':0,'12':3.4}
        d={'picks':picks}
        grade_picks(d,[totals],1,team_count=2,roster_positions=['RB','WR','FLEX'])
        self.assertEqual(picks[-2]['grade'],'F');self.assertFalse(picks[-2]['hit'])
        self.assertEqual(picks[-1]['grade'],'F');self.assertFalse(picks[-1]['hit'])
        self.assertTrue(picks[8]['hit']);self.assertGreaterEqual(picks[8]['grade_score'],90)
    def test_utility_is_nonnegative_and_increases_with_points(self):
        self.assertEqual(player_utility(0,80,100),0)
        self.assertEqual(player_utility(0,140,100),0)
        self.assertLess(player_utility(3.4,80,100),player_utility(60,80,100))
        self.assertLess(player_utility(60,80,100),player_utility(180,80,100))
        self.assertEqual(return_score(1),90)
        self.assertEqual(return_score(2),100)
        self.assertEqual(return_score(0),45)
        self.assertLess(grade_weight(19),.12)
    def test_undrafted_alternatives_raise_floor(self):
        p=[{'player_id':str(i),'pick':i,'round':i,'position':'RB'} for i in range(1,5)]
        points={'1':100,'2':80,'3':50,'4':5,'waiver':300}
        grade_picks({'picks':p},[points],1,team_count=1,roster_positions=['RB'],catalog={'waiver':{'position':'RB'}})
        self.assertGreater(p[-1]['undrafted_reference'],0)
        self.assertGreaterEqual(p[-1]['minimum_value'],.5*p[-1]['undrafted_reference']-.01)
        self.assertEqual(p[-1]['grade'],'F')

    def test_v4_calibration(self):
        self.assertGreaterEqual(return_score(.75),80)
        self.assertLess(return_score(.75),83)
        self.assertGreaterEqual(return_score(1.29),93)
        self.assertEqual(return_score(0),45)
        self.assertLess(return_score(.25),63)

    def test_both_finalists_same_matchup(self):
        season={'id':'x','complete':True,'last_week':14,'final_week':17,'roster_positions':['QB','FLEX','BN'],'teams':[{'roster_id':2,'final_place':1},{'roster_id':4,'final_place':2}],'drafts':[]}
        def row(rid,mid,score):
            return {'roster_id':rid,'matchup_id':mid,'starters':['a','b'],'players':['a','b'],'starters_points':[score,20],'points':score+20}
        def fetch(path):
            return [row(2,1,10),row(4,2,5)] if path.endswith('/17') else [row(2,1,30),row(4,1,15)]
        final_lineup(season,fetch,{})
        self.assertEqual([t['final_lineup']['week'] for t in season['teams']],[16,16])
        self.assertEqual([t['final_lineup']['points'] for t in season['teams']],[50,35])

    def test_finalist_rank_full_pool_and_ties(self):
        starters=[{'id':'a','position':'RB'},{'id':'b','position':'RB'},{'id':'q','position':'QB','slot':'SUPER_FLEX'},{'id':'missing','position':'RB'},{'id':'0'}]
        season={'year':2025,'complete':True,'teams':[{'final_place':1,'final_lineup':{'starters':starters,'bench':[{'id':'bench','position':'RB'}]}}],'drafts':[]}
        catalog={pid:{'position':'RB'} for pid in ('a','b','undrafted','bench','missing')}
        catalog['q']={'position':'QB'}
        weekly=[{'a':20,'b':20,'undrafted':30,'bench':5,'q':40},{'a':10,'b':10,'undrafted':20,'bench':5,'q':10}]
        finalist_position_ranks(season,weekly,2,catalog)
        self.assertEqual([p.get('season_position_rank') for p in starters],[2,2,1,None,None])
        self.assertEqual(starters[0]['season_points'],30)
        self.assertNotIn('season_position_rank',season['teams'][0]['final_lineup']['bench'][0])
        finalist_position_ranks(season,weekly,1,catalog)
        self.assertIsNone(starters[0]['season_position_rank'])
