# Lodge Meeting Conflict Analyzer

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.4-blue.svg)](https://www.typescriptlang.org/)
[![Test Coverage](https://img.shields.io/badge/coverage-100%25-brightgreen.svg)]()
[![Node Version](https://img.shields.io/badge/node-%3E%3D22.16.0-brightgreen.svg)]()

A sophisticated geographic analysis tool for Masonic lodge scheduling. Helps lodges identify optimal meeting days by analyzing scheduling conflicts with other lodges, taking into account geographic distance and travel feasibility.

## Overview

This tool combines geographic distance calculations, conflict detection algorithms, and distance-weighted scoring to help lodges find optimal meeting days that maximize inter-lodge visitation opportunities. The closer a conflicting lodge is, the more that conflict matters.

**Key Features:**

- 🗺️ **Distance-weighted conflict scoring** - Nearby conflicts matter more than distant ones
- 📊 **Interactive HTML reports** - Beautiful visualizations with maps and charts
- 📈 **Batch analysis mode** - Analyze all lodges at once for statewide patterns
- 🎯 **Flexible search radius** - Focus on regional or statewide analysis
- 📅 **Exception handling** - Respects seasonal breaks ("except July, August")
- 📉 **Multiple output formats** - CSV summaries, detailed data, and interactive reports

## Installation

```bash
# Clone the repository
git clone git@github.com:chernandez7/masonic-lodge-analysis.git
cd masonic-lodge-analysis

# Install dependencies
npm install
```

## Data Requirements

**⚠️ Important:** This repository does not include lodge data. You must provide your own `lodges.ts` file containing information about the lodges in your jurisdiction.

### Data File Structure

Create a file named `lodges.ts` in the root directory with the following structure:

```typescript
export const LODGES = [
  {
    id: 123, // Unique identifier
    lat: 42.9634, // Latitude (decimal degrees)
    lng: -85.6681, // Longitude (decimal degrees)
    address: "123 Main St", // Street address
    address2: "", // Suite/unit (optional)
    city: "Grand Rapids", // City name
    state: "MI", // State abbreviation
    zip: "49503", // ZIP code
    lodges:
      "<div><h4><a href='/lodge/123'>Example Lodge 1</a></h4><p>Phone Number: 555-1234<br>Meeting Times: 1st Monday @ 7:00 PM, Every month</div>",
  },
  // ... more lodges
];
```

### Meeting Times Format

The `lodges` field should be an HTML string containing the meeting schedule. The parser expects meeting times in the format:

- `"1st Monday @ 7:00 PM, Every month"`
- `"2nd Tuesday @ 7:30 PM, Every month, except July, August"`
- `"Last Thursday @ 7:00 PM, Every month"`

**Note:** `lodges.ts` is excluded from git via `.gitignore` to keep the repository jurisdiction-agnostic.

## Quick Start

### Single Lodge Analysis

Analyze a specific lodge to find the best meeting day options:

```bash
# Analyze a specific lodge (all lodges statewide considered)
npm run analyze -- --lodge "Your Lodge Name"

# Limit analysis to lodges within 100 miles
npm run analyze -- --lodge "Your Lodge Name" --radius 100

# Skip HTML report generation
npm run analyze -- --lodge "Your Lodge Name" --no-html
```

### Batch Analysis

Analyze all lodges at once to get recommendations for everyone:

```bash
# Generate recommendations for all lodges
npm run analyze -- --all-lodges

# Exclude weekends from analysis
npm run analyze -- --all-lodges --no-weekends
```

### Parse Lodge Data

If you need to regenerate the parsed lodge data from the raw source:

```bash
npm run parse
```

### Check Data Quality

Verify meeting time parsing and data quality:

```bash
npm run check:missing
```

## Output Files

The tool generates several output files in the root directory:

| File                            | Description                                                |
| ------------------------------- | ---------------------------------------------------------- |
| `meeting-analysis-summary.csv`  | Ranked meeting day options with conflict counts and scores |
| `meeting-analysis-detailed.csv` | Complete list of conflicting lodges for each option        |
| `meeting-analysis-report.html`  | Interactive HTML report with charts and maps               |
| `all-lodges-analysis.csv`       | Batch analysis with top 3 recommendations per lodge        |

**Note:** These generated files are excluded from git (see `.gitignore`).

## How It Works

### Conflict Detection

Two lodges are considered to have a meeting conflict if they meet on the same week and day of the month:

- ✅ Both meet on "2nd Monday" = Conflict
- ❌ One meets "2nd Monday", other meets "3rd Monday" = No conflict
- ✅ "5th Thursday" and "Last Thursday" are treated as equivalent

The tool respects exception months (e.g., "except July, August") when calculating conflicts.

### Distance Weighting

Conflicts with nearby lodges are weighted more heavily than distant ones:

```
Impact Weight = 1 / (1 + Distance / 50)

Examples:
  0 miles  → weight 1.00 (full impact)
  25 miles → weight 0.67 (high impact)
  50 miles → weight 0.50 (moderate impact)
 100 miles → weight 0.33 (low impact)
 200 miles → weight 0.20 (minimal impact)
```

This ensures recommendations prioritize avoiding conflicts with lodges members are most likely to visit.

## Architecture & Data Flow

```mermaid
graph TB
    subgraph Input["📥 Input Data"]
        A[lodges.ts<br/>Raw HTML Data<br/>244 Locations]
    end

    subgraph Parser["🔄 Parser Pipeline"]
        B[parseLodges.ts]
        B1[HTML Decoding]
        B2[Meeting Time Extraction]
        B3[Data Validation]
        B --> B1 --> B2 --> B3
    end

    subgraph Parsed["💾 Structured Data"]
        C[lodges-parsed.json<br/>241 Lodges<br/>98.77% Valid]
        D[lodges-parsed.csv]
    end

    subgraph Analyzer["⚙️ Analysis Engine"]
        E[analyzeMeetings.ts]
        E1[Conflict Detection<br/>Same Week + Day]
        E2[Distance Calculation<br/>Haversine Formula]
        E3[Weighted Scoring<br/>Nearby = Higher Impact]
        E4[Recommendation Ranking]
        E --> E1 --> E2 --> E3 --> E4
    end

    subgraph Output["📊 Reports & Analysis"]
        F[meeting-analysis-summary.csv<br/>Top 20 Options]
        G[meeting-analysis-detailed.csv<br/>All Conflicts Listed]
        H[meeting-analysis-report.html<br/>Interactive Charts & Maps]
        I[all-lodges-analysis.csv<br/>Batch Recommendations]
    end

    subgraph Quality["✅ Quality Check"]
        J[checkMissing.ts<br/>Data Quality Report]
    end

    A --> B
    B3 --> C
    B3 --> D
    C --> E
    C --> J
    E4 --> F
    E4 --> G
    E4 --> H
    E4 --> I

    style Input fill:#e3f2fd
    style Parser fill:#fff3e0
    style Parsed fill:#f3e5f5
    style Analyzer fill:#e8f5e9
    style Output fill:#fce4ec
    style Quality fill:#fff9c4
```

**Key Workflows:**

1. **Data Preparation**: `npm run parse` → Converts raw HTML to structured JSON/CSV
2. **Single Lodge Analysis**: `npm run analyze -- --lodge "Name"` → Analyzes conflicts for one lodge
3. **Batch Analysis**: `npm run analyze -- --all-lodges` → Processes all 241 lodges
4. **Quality Validation**: `npm run check:missing` → Verifies data integrity

## Project Structure

```
scripts/
├── lodges.ts                # Raw Michigan lodge data source
├── parseLodges.ts           # Parser that extracts structured data
├── analyzeMeetings.ts       # Main analysis engine
├── checkMissing.ts          # Data quality checker
├── ANALYSIS_README.md       # Detailed analysis documentation
├── lodges-parsed.json       # Generated: structured lodge data
├── lodges-parsed.csv        # Generated: CSV format
├── meeting-analysis-*.csv   # Generated: analysis results
├── meeting-analysis-report.html  # Generated: HTML report
├── package.json             # Project metadata and scripts
├── tsconfig.json            # TypeScript configuration
└── README.md                # This file
```

## Adapting for Other Jurisdictions

This tool is currently configured for Michigan lodges, but can be adapted for any jurisdiction:

### Step 1: Gather Your Lodge Data

Create a data structure with the following information for each lodge:

- Lodge name
- Geographic coordinates (latitude/longitude)
- Meeting times (e.g., "2nd Wednesday @ 7:30 PM")
- Address information
- Exception months (if any)

### Step 2: Update the Data Source

Replace or modify `lodges.ts` with your jurisdiction's data:

```typescript
// Example structure
export const LODGES = [
  {
    locationId: 1,
    location: "City Name, State",
    coordinates: { lat: 42.7789, lng: -86.2289 },
    address: {
      street: "123 Main St",
      city: "City Name",
      state: "ST",
      zip: "12345",
    },
    lodges: [
      {
        lodgeId: 1,
        name: "Lodge Name #123",
        phone: "(555) 123-4567",
        meetingTimes: "2nd Wednesday @ 7:30 PM, Every month",
      },
    ],
  },
  // ... more locations
];
```

### Step 3: Meeting Time Format

The parser expects meeting times in natural language format:

**Supported Formats:**

- `"2nd Wednesday @ 7:30 PM"`
- `"1st and 3rd Thursday @ 7:00 PM"`
- `"Last Friday @ 6:30 PM, except July and August"`
- `"4th Monday @ 7:30 PM, Every month"`

**Required Elements:**

- Week indicator: `1st`, `2nd`, `3rd`, `4th`, `5th`, or `Last`
- Day of week: `Monday` through `Sunday`
- Optional: Time (e.g., `@ 7:30 PM`)
- Optional: Exception months (e.g., `except July and August`)

### Step 4: Parse and Analyze

```bash
# Parse your new data
npm run parse

# Check data quality
npm run check:missing

# Run analysis
npm run analyze -- --lodge "Your Lodge Name"
```

### Data Format Notes

- **Coordinates**: Use decimal format (e.g., `42.7789, -86.2289`)
- **Meeting Times**: Natural language is parsed automatically
- **JSON Output**: The parser generates `lodges-parsed.json` for analysis
- **Data Quality**: Run `check:missing` to verify parsing success

## CLI Reference

### analyzeMeetings.ts Options

```
--lodge <name>       Lodge name to analyze (required for single analysis)
--radius <miles>     Search radius in miles (default: 10000 = statewide)
--all-lodges         Analyze all lodges and generate batch report
--no-weekends        Exclude Saturday and Sunday from analysis
--no-csv             Skip CSV export
--no-console         Skip console output
--no-html            Skip HTML report generation
--no-viz             Skip console visualizations
--help               Show help message
```

### Examples

```bash
# Regional analysis (100-mile radius)
npm run analyze -- --lodge "Lodge Name" --radius 100

# Quick console-only analysis
npm run analyze -- --lodge "Lodge Name" --no-html --no-csv

# Batch analysis excluding weekends
npm run analyze -- --all-lodges --no-weekends

# Statewide analysis with all outputs
npm run analyze -- --lodge "Lodge Name"
```

## Development

### Type Checking

```bash
npm run type-check
```

### Build

```bash
npm run build
```

## Data Quality

**Current Michigan Dataset:**

- 244 locations across Michigan
- 241 lodges with parseable meeting times (98.77% success rate)
- Full geographic coverage with latitude/longitude coordinates

Run `npm run check:missing` to see parsing statistics and unparseable meeting times.

## Use Cases

1. **Single Lodge Planning** - Find the best meeting day to maximize visitation opportunities
2. **Regional Coordination** - Identify scheduling patterns within your district
3. **Statewide Analysis** - Understand broader scheduling trends and congestion
4. **Multi-lodge Membership** - Plan attendance across multiple lodges without conflicts
5. **New Lodge Formation** - Choose an optimal meeting day from the start
6. **Schedule Changes** - Make data-driven decisions when considering a meeting day change

## Technical Details

- **Language**: TypeScript
- **Runtime**: Node.js (ES Modules)
- **Distance Calculation**: Haversine formula
- **Visualization**: Chart.js (HTML reports), ASCII charts (console)
- **Data Format**: JSON (structured), CSV (tabular)
- **Map Integration**: Leaflet.js (in HTML reports)

## Contributing

Contributions are welcome! Areas for enhancement:

- Support for additional meeting time formats
- Integration with official Grand Lodge data sources
- Web-based UI for non-technical users
- Additional visualization types
- Export to other formats (Excel, PDF)
- Integration with calendar applications

## License

MIT License - See [LICENSE](LICENSE) file for details.

## Author

Christopher Hernandez

## Acknowledgments

Built to support fraternal cooperation and inter-lodge visitation in the Masonic community. While developed with Michigan lodges in mind, the tool is designed to be useful for any jurisdiction.
