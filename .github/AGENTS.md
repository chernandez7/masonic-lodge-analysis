# Lodge Meeting Analyzer - Project Guidelines

## Project Overview

This is a TypeScript-based geographic analysis tool for Masonic lodge meeting scheduling. It parses lodge data, calculates distance-weighted conflicts, and generates interactive reports (CSV, HTML) to help lodges optimize meeting days for inter-lodge visitation.

## Architecture

**Two-phase pipeline:**

1. **Parser** - Extracts structured data from raw Michigan lodge data
2. **Analyzer** - Performs conflict analysis with geographic weighting

**Key files:**

- `lodges.ts` - Raw data source (Michigan-specific, but adaptable)
- `parseLodges.ts` - Parser with regex-based meeting time extraction
- `analyzeMeetings.ts` - Main analysis engine (2200+ lines)
- `checkMissing.ts` - Data quality validation

**Generated files** (gitignored):

- `*.json`, `*.csv`, `*.html` - All outputs are regenerated on each run

## Code Conventions

### TypeScript Standards

- ES Modules (`"type": "module"` in package.json)
- Strict mode enabled
- Use explicit types for function parameters and return values
- Interfaces defined inline near usage

### Data Flow

1. Raw data → Parser → `lodges-parsed.json`
2. Parsed data → Analyzer → Analysis outputs (CSV/HTML)
3. No intermediate files are committed

### Meeting Time Format

Natural language strings parsed via regex:

- Format: `"2nd Wednesday @ 7:30 PM, except July and August"`
- Required: Week indicator (1st-5th/Last) + Day name (Monday-Sunday)
- Optional: Time, exception months

## Build and Test

```bash
npm install          # Install dependencies
npm run type-check   # TypeScript validation (no output files)
npm run build        # Compile to dist/ (optional)

# Parse raw lodge data
npm run parse

# Check data quality
npm run check:missing

# Single lodge analysis
npm run analyze -- --lodge "Lodge Name"

# Batch analysis (all lodges)
npm run analyze -- --all-lodges
```

## Working with the Codebase

### Adding Features to Analysis

- Main logic in `analyzeMeetings.ts` → `runFullAnalysis()` function
- Conflict detection: `findConflictingLodges()` checks same week+day
- Distance weighting: `calculateDistanceWeightedScore()` uses Haversine formula
- HTML generation: Inline templates with Chart.js/Leaflet CDN links

### Adapting for Other Jurisdictions

1. Replace/modify `lodges.ts` with new raw data
2. Ensure data includes: coordinates, meeting times, lodge names
3. Run parser to generate `lodges-parsed.json`
4. Analysis engine is location-agnostic

### Output Customization

- CSV exports: `exportToCSV()` and `exportDetailedAnalysis()`
- HTML reports: Inline template in `generateHTMLReport()`
- Console visualizations: ASCII bar charts in `printVisualizationsToConsole()`

## Important Notes

- **No hardcoded defaults**: Removed "Grand Haven" default; `--lodge` flag now required for single-lodge analysis
- **Generated files excluded**: All `*.csv`, `*.json`, `*.html` are gitignored except config files
- **Distance-first design**: Geographic proximity is core to conflict weighting
- **Batch mode**: `--all-lodges` flag processes all 241 lodges for statewide coordination

## Documentation

- Main README: Project overview and quick start
- `ANALYSIS_README.md`: Detailed analysis features and CLI options
- Inline code comments: Focus on "why" over "what" for complex algorithms

## Data Quality

Current dataset (Michigan):

- 244 locations, 241 with parseable meeting times (98.77% success)
- Run `npm run check:missing` to audit unparseable entries
- Parser handles variations in meeting time format but some edge cases remain
