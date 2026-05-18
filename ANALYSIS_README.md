# Lodge Meeting Conflict Analysis Tool

Analyzes lodge meeting schedules to find optimal meeting days with minimal conflicts. Features rich visualizations including console bar charts and interactive HTML reports.

## Quick Start

```bash
# Analyze a specific lodge with all lodges statewide
npm run analyze:meetings -- --lodge "Your Lodge Name"

# Analyze EVERY lodge in Michigan and get recommendations for all
npm run analyze:meetings -- --all-lodges

# Limit to specific radius
npm run analyze:meetings -- --radius 100
npm run analyze:meetings -- --radius 200

# Different lodge
npm run analyze:meetings -- --lodge "Three Oaks"

# Skip HTML report or visualizations
npm run analyze:meetings -- --no-html --no-viz
```

## Features

✅ **Distance-based filtering** - Configurable search radius (default: all lodges)
✅ **Conflict detection** - Same day/week = conflict (e.g., "2nd Monday")  
✅ **Exception month handling** - Respects "except July, August" clauses
✅ **5th/Last equivalence** - Treats "5th Thursday" and "Last Thursday" as same
✅ **Batch analysis mode** - Analyze ALL 241 lodges at once with `--all-lodges` flag
✅ **Console visualizations** - ASCII bar charts showing conflict patterns
✅ **Interactive HTML reports** - Beautiful charts with Chart.js
✅ **Multiple CSV exports** - Summary and detailed conflict data
✅ **Monthly breakdowns** - Shows conflicts per month accounting for exceptions

## Output Files

1. **meeting-analysis-summary.csv** - One row per meeting day option with:
   - Rank, meeting day, conflict count, percentages
   - Average/nearest conflict distances
   - Monthly conflict breakdowns

2. **meeting-analysis-detailed.csv** - Every conflicting lodge listed:
   - Lodge names, cities, distances
   - Meeting times for each conflict

3. **meeting-analysis-report.html** - Interactive HTML report with:
   - Beautiful gradient cards showing best/worst options
   - Interactive bar charts (Chart.js)
   - Day-of-week and week-of-month aggregations
   - Responsive design for mobile/desktop

4. **all-lodges-analysis.csv** - Batch analysis (with `--all-lodges` flag):
   - One row per lodge with top 3 recommendations
   - Current meeting vs. recommended meeting day
   - Conflict counts for each recommendation
   - Useful for statewide planning and coordination

## Batch Analysis Mode (NEW!)

Run `npm run analyze:meetings -- --all-lodges` to analyze **every single lodge** in Michigan:

**What it does:**

- Processes all 241 lodges with valid meeting data
- Finds the top 3 best meeting day options for each lodge
- Shows statewide patterns and trends
- Generates a comprehensive CSV with recommendations for all lodges

**Sample Output:**

```
🏛️  BATCH ANALYSIS: Processing 244 lodges...
Progress: 244/244 (100.0%)

📊 BATCH ANALYSIS SUMMARY
================================================================================

📈 Statistics:
  Total Lodges Analyzed: 241
  Lodges with ZERO conflict options: 241 (100.0%)
  Average conflicts in best option: 0.0

🏆 Most Common Best Meeting Days:
  1. 2nd Friday - 239 lodges (99.2%)
  2. 1st Sunday - 1 lodges (0.4%)
  3. 1st Saturday - 1 lodges (0.4%)
```

**Key Findings:**

- **99.2% of lodges** would have zero conflicts if they moved to **2nd Friday**
- Only 2 lodges already meet on their optimal day (Alexandria Lodge - 1st Sunday, Tuscan-Mt. Gilead - 1st Saturday)
- The statewide optimal day is clearly **2nd Friday** with virtually no conflicts
- This suggests massive opportunity for coordination and multi-lodge attendance

## Console Visualizations

The tool displays ASCII bar charts directly in your terminal:

📅 **Total Conflicts by Day of Week** - See which days are most popular
📊 **Total Conflicts by Week of Month** - Identify busy weeks (1st week is usually packed!)
📈 **Conflict Distribution** - Histogram showing how many days have 0, 1-5, 6-10, etc. conflicts

## CLI Options

```
--lodge <name>    Target lodge to analyze (required for single lodge analysis)
--radius <miles>  Search radius in miles (default: all lodges)
--all-lodges      Analyze ALL lodges and generate batch report
--no-csv          Skip CSV export
--no-console      Skip console output
--no-html         Skip HTML report generation
--no-viz          Skip console visualizations
--help            Show help message
```

**Note:** By default, the tool analyzes ALL lodges statewide (effectively unlimited radius). Use `--radius <miles>` to limit the search area if you only want to consider nearby lodges.

**Batch Mode:** Use `--all-lodges` to process every lodge and get recommendations for all 241 lodges at once. This is perfect for statewide coordination and strategic planning.

## Example Analysis Output

- **4th week is wide open** - Almost no lodges meet in the 4th week (1 conflict total!)
- **1st week is packed** - 163 total conflicts across all days in 1st week
- **Friday is best day** - Only 2 total conflicts across all Fridays (statewide!)
- **Tuesday/Thursday popular** - 69 and 64 conflicts respectively
- **49% of slots conflict-free** - 17 out of 35 possible meeting days have zero conflicts
- **Statewide coverage** - Analyzing all 243 lodges gives complete picture of meeting patterns

## Statistical Analysis Ideas

The tool provides data for deeper analysis:

1. **Geographic clustering** - Which regions prefer which days?
2. **Travel time optimization** - Find secondary lodges within driving distance
3. **Seasonal patterns** - Summer/winter months with fewer conflicts
4. **Consecutive day analysis** - Avoid back-to-back meeting nights
5. **Multi-lodge circuits** - Plan attending 2-3 lodges monthly
6. **Time slot analysis** - Break down by meeting times (6:30 PM, 7:00 PM, 7:30 PM, 8:00 PM)
7. **Statewide coordination** - Use batch analysis (`--all-lodges`) to identify opportunities for coordinated schedule changes across regions

## HTML Report Features

The interactive HTML report includes:

- **📍 Lodge Information Card** - Target lodge details and search parameters
- **🎯 Best Options Grid** - Top 5 recommendations with gradient cards
- **⚠️ Worst Options Grid** - Most congested days to avoid
- **📊 Interactive Charts**:
  - Day of Week bar chart
  - Week of Month bar chart
  - Top 10 best options
  - Top 10 worst options
- **Responsive Design** - Works on desktop, tablet, and mobile
- **No Dependencies** - Opens directly in any browser, no server needed

## Technical Details

- **Default scope**: All lodges statewide (10000-mile radius to ensure complete coverage)
- **Radius override**: Use `--radius <miles>` to limit to nearby lodges only
- **Conflict definition**: Same specific day-week combo (e.g., both "2nd Monday") regardless of time. Each meeting is a 3-4+ hour commitment (social time, dinner, meeting).
- **Distance calculation**: Haversine formula using lat/lng coordinates
- **Data source**: lodges-parsed.json with 244 lodges across Michigan (98.77% data quality)
- **Visualization**: Chart.js loaded from CDN (no npm install needed)
- **Console charts**: Pure ASCII/Unicode block characters for terminal display

## Example Output

```
📊 VISUAL CONFLICT ANALYSIS
================================================================================

📅 Total Conflicts by Day of Week (Statewide - 243 lodges)
---------------------------------
Monday               ██ 43 (4%)
Tuesday              ███ 69 (6%)
Wednesday            ██ 56 (5%)
Thursday             ███ 64 (5%)
Friday                2 (0%)
Saturday              5 (0%)
Sunday                1 (0%)

📊 Total Conflicts by Week of Month
-----------------------------------
Week 1               █████ 163 (10%)
Week 2               ██ 57 (3%)
Week 3               █ 18 (1%)
Week 4                1 (0%)
Last/5th week         1 (0%)

📈 Conflict Distribution (Meeting Day Options)
----------------------------------------------
0 conflicts          ████████████████████████ 17 (49%)
1-5 conflicts        ██████████████ 10 (29%)
6-10 conflicts       █ 1 (3%)
11-20 conflicts      ████ 3 (9%)
21+ conflicts        ██████ 4 (11%)
```

Perfect for making data-driven decisions about when to schedule your lodge meeting!
