# ACP Sleeper archive

Static league history for Sleeper league 1352002004108468224. Run python -m unittest discover -s tests -v, then python scripts/build.py. Serve site/ with python -m http.server --directory site 8000. GitHub Pages source should be GitHub Actions.

## Ownership
config/ownership.json contains aliases (manager ID to display name), additional_league_ids for disconnected seasons, and assignments with league_id, roster_id, from_week, through_week, manager_id. Week ranges are inclusive and cannot overlap. Unknown ownership is excluded from manager career results; roster and draft strategy results remain available. API snapshot owners and draft pickers are evidence only.

## Methodology
Initial release: linked seasons, H2H regular season results, explicit bracket placements, draft slot and positional strategy. Completed seasons only for strategy; unknown final placements excluded, no invented grades. Original draft slot is mapped to roster, actual picks follow receiving roster. Median games, official tiebreaks, playoff career attribution, transaction analytics and historical player grades are not yet implemented. Public website displays manager labels and IDs, no credentials. Live API import must succeed before deployment.

## Draft value and ownership update
Missing slot maps are recovered only from unambiguous one-to-one pick evidence. If historical draft picker and season roster owner agree, regular-season games are provisionally attributed; explicit manual ranges override inference and conflicts remain unresolved. Bracket-local consolation ranks are offset from playoff ranks; toilet-bowl progression is considered. Draft grades use actual league-scored regular-season points, positional draft order versus scoring rank, with a B- baseline (82), rank improvement rewarded, early rounds weighted by inverse square root of round. Weekly full-stat feeds must agree with actual matchup scores; missing player weeks are unknown rather than zero. Grades require at least 80% positional peer coverage, at least three comparable picks, and 80% team/position coverage. 2026 is provisional. This is relative positional draft value, not predictive grading or roster management.

## Draft page presentation
Manager Drafts has status filtering, sortable columns, a frozen manager column, alternating red/blue rows, and season-specific columns. Hit rate is pooled across graded picks; missing grades are excluded rather than counted as misses. Overall and position grades require 80% pick coverage. Display positions are QB, RB, WR, TE and Other; underlying historical positions are preserved. Draft Stats has no redundant first-round-position filter and uses concise outcome columns.
