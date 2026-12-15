# ACP Sleeper archive

Static league history for Sleeper league 1352002004108468224. Run python -m unittest discover -s tests -v, then python scripts/build.py. Serve site/ with python -m http.server --directory site 8000. GitHub Pages source should be GitHub Actions.

## Ownership
config/ownership.json contains aliases (manager ID to display name), additional_league_ids for disconnected seasons, and assignments with league_id, roster_id, from_week, through_week, manager_id. Week ranges are inclusive and cannot overlap. Unknown ownership is excluded from manager career results; roster and draft strategy results remain available. API snapshot owners and draft pickers are evidence only.

## Methodology
Initial release: linked seasons, H2H regular season results, explicit bracket placements, draft slot and positional strategy. Completed seasons only for strategy; unknown final placements excluded, no invented grades. Original draft slot is mapped to roster, actual picks follow receiving roster. Median games, official tiebreaks, playoff career attribution, transaction analytics and historical player grades are not yet implemented. Public website displays manager labels and IDs, no credentials. Live API import must succeed before deployment.
