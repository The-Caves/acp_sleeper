import unittest
from scripts.build import owner_at, finishes, week_results, build
class ArchiveTests(unittest.TestCase):
    def test_transfer(self):
        a=[dict(league_id='a',roster_id=1,from_week=1,through_week=6,manager_id='old'),dict(league_id='a',roster_id=1,from_week=7,through_week=14,manager_id='new')]
        self.assertEqual(owner_at(a,'a',1,6),'old');self.assertEqual(owner_at(a,'a',1,7),'new');self.assertIsNone(owner_at(a,'b',1,7))
        with self.assertRaises(ValueError):owner_at(a+[a[0]],'a',1,1)
    def test_brackets(self):
        self.assertEqual(finishes([[dict(p=1,w=2,l=4),dict(w=3,l=1)]]),{2:1,4:2})
    def test_custom_score(self):
        rows=week_results([dict(roster_id=1,matchup_id=1,points=10,custom_points=0),dict(roster_id=2,matchup_id=1,points=3)])
        self.assertEqual(rows[0]['result'],'L');self.assertEqual(rows[0]['points'],0)
    def test_import(self):
        fixture={'state/nfl':{'season':'2026','week':15},'league/a':{'league_id':'a','season':'2026','status':'complete','settings':{'playoff_week_start':2},'previous_league_id':'b'},'league/b':{'league_id':'b','season':'2025','status':'complete','settings':{'playoff_week_start':2}}}
        for lid in ('a','b'):
            fixture.update({f'league/{lid}/users':[{'user_id':'new','display_name':'New'}],f'league/{lid}/rosters':[{'roster_id':1,'owner_id':'new'},{'roster_id':2}],f'league/{lid}/matchups/1':[dict(roster_id=1,matchup_id=1,points=10),dict(roster_id=2,matchup_id=1,points=3)],f'league/{lid}/winners_bracket':[dict(p=1,w=1,l=2)],f'league/{lid}/losers_bracket':[],f'league/{lid}/drafts':[]})
        d=build({'league_id':'a','aliases':{'old':'Old'},'assignments':[dict(league_id='b',roster_id=1,from_week=1,through_week=1,manager_id='old')]},fixture.__getitem__)
        self.assertEqual(len(d['seasons']),2);self.assertIsNone(d['seasons'][0]['games'][0]['manager_id']);self.assertEqual(d['seasons'][1]['games'][0]['manager_id'],'old')
if __name__=='__main__':unittest.main()
