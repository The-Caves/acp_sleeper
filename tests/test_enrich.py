import unittest
from scripts.enrich import draft_slots,reconcile,grade_picks,aggregate,weekly_points,final_lineup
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
