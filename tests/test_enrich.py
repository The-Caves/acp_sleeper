import unittest
from scripts.enrich import draft_slots,reconcile,grade_picks,aggregate,weekly_points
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
        d={'picks':picks};grade_picks(d,[{'1':2,'2':8,'3':5,'4':12}],1)
        self.assertEqual(picks[0]['grade'],'F');self.assertEqual(picks[3]['grade'],'A+');self.assertIsNotNone(aggregate(picks)['score'])
        grade_picks(d,[{'1':2,'2':8,'3':5}],1);self.assertIsNone(aggregate(picks)['score'])
    def test_no_unknown_zero(self):
        vals,ok=weekly_points({'a':7},{},{'rec':1},{'a','b'});self.assertEqual(vals,{'a':7});self.assertFalse(ok)
