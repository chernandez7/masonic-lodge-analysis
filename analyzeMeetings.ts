import { readFileSync, writeFileSync } from "fs";
import { resolve } from "path";

// ES Module compatibility - use process.cwd() as fallback for tests
const __dirname: string = process.cwd();

// ============================================================================
// Type Definitions
// ============================================================================

interface Coordinates {
  lat: number;
  lng: number;
}

interface Address {
  street: string;
  city: string;
  state: string;
  zip: string;
}

interface Contact {
  phone: string;
  email: string;
  website: string;
  logo: string;
}

interface Meeting {
  recurrence: string; // RRULE format
  time: string; // HH:MM format
  notes: string;
}

interface Metadata {
  source: string;
  lastVerified: string;
}

interface Lodge {
  id: string;
  name: string;
  number: string;
  organization: string;
  state: string;
  grandLodge: string;
  address: Address;
  location: Coordinates;
  contact: Contact;
  meetings: Meeting[];
  metadata: Metadata;
  bookedDates?: string[]; // e.g., ["1st Monday", "2nd Tuesday", "3rd Saturday"]
}

interface ParsedMeetingTime {
  weekOfMonth: number; // 1-5 (5 represents "Last")
  dayOfWeek: string; // Monday, Tuesday, etc.
  time: string; // e.g., "7:30 PM" or "19:00"
  exceptMonths: string[]; // e.g., ["July", "August"]
  raw: string; // Original string or RRULE
}

interface LodgeWithDistance {
  lodge: Lodge;
  distance: number; // miles
  parsedMeeting: ParsedMeetingTime | null;
}

interface ConflictAnalysis {
  weekOfMonth: number;
  dayOfWeek: string;
  conflictCount: number;
  conflictingLodges: LodgeWithDistance[];
  averageDistance: number;
  nearestConflict: number; // distance to nearest conflicting lodge
  monthlyConflicts: { [month: string]: number }; // conflicts per month considering exceptions
  weightedConflictScore: number; // distance-weighted conflict score (higher = worse)
}

interface Config {
  targetLodgeName: string;
  radiusMiles: number;
  outputCsv: boolean;
  outputConsole: boolean;
  outputHtml: boolean;
  showVisualizations: boolean;
  analyzeAllLodges: boolean;
  excludeWeekends: boolean;
}

// ============================================================================
// Meeting Time Parser
// ============================================================================

const DAYS_OF_WEEK = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

// ============================================================================
// RRULE Parser
// ============================================================================

function parseRRULE(rrule: string, timeStr: string): ParsedMeetingTime | null {
  if (!rrule) return null;

  const result: ParsedMeetingTime = {
    weekOfMonth: 0,
    dayOfWeek: "",
    time: convertTimeTo12Hour(timeStr),
    exceptMonths: [],
    raw: rrule,
  };

  // Parse BYDAY parameter: e.g., "1WE", "2MO", "5TH"
  const byDayMatch = rrule.match(/BYDAY=(\d)?([A-Z]{2})/);
  if (byDayMatch) {
    const weekNum = byDayMatch[1] ? parseInt(byDayMatch[1]) : undefined;
    const dayCode = byDayMatch[2];

    // Set week of month (default to 1 if not specified)
    result.weekOfMonth = weekNum || 1;

    // Convert day code to day name
    const dayMap: { [key: string]: string } = {
      MO: "Monday",
      TU: "Tuesday",
      WE: "Wednesday",
      TH: "Thursday",
      FR: "Friday",
      SA: "Saturday",
      SU: "Sunday",
    };

    result.dayOfWeek = dayMap[dayCode] || "";
  }

  // Parse BYMONTH for exception months (e.g., "BYMONTH=1,2,3,4,5,6,9,10,11,12" means July/August excluded)
  const byMonthMatch = rrule.match(/BYMONTH=([\d,]+)/);
  if (byMonthMatch) {
    const includedMonths = byMonthMatch[1].split(",").map((m) => parseInt(m));
    const monthNames = [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ];

    for (let i = 1; i <= 12; i++) {
      if (!includedMonths.includes(i)) {
        result.exceptMonths.push(monthNames[i - 1]);
      }
    }
  }

  // Return null if we couldn't parse essential data
  if (!result.weekOfMonth || !result.dayOfWeek) {
    return null;
  }

  return result;
}

function convertTimeTo12Hour(timeStr: string): string {
  if (!timeStr) return "";

  // Already in 12-hour format
  if (/\s*[AP]M/i.test(timeStr)) {
    return timeStr;
  }

  // Convert from 24-hour format (HH:MM)
  const match = timeStr.match(/(\d{1,2}):(\d{2})/);
  if (!match) return timeStr;

  const hours = parseInt(match[1]);
  const minutes = match[2];

  if (hours === 0) {
    return `12:${minutes} AM`;
  } else if (hours < 12) {
    return `${hours}:${minutes} AM`;
  } else if (hours === 12) {
    return `12:${minutes} PM`;
  } else {
    return `${hours - 12}:${minutes} PM`;
  }
}

function parseMeetingTime(meeting: Meeting): ParsedMeetingTime | null {
  if (!meeting || !meeting.recurrence) return null;

  return parseRRULE(meeting.recurrence, meeting.time);
}

// ============================================================================
// Distance Calculator (Haversine Formula)
// ============================================================================

function degreesToRadians(degrees: number): number {
  return degrees * (Math.PI / 180);
}

function calculateDistance(coord1: Coordinates, coord2: Coordinates): number {
  const earthRadiusMiles = 3959; // Earth's radius in miles

  const dLat = degreesToRadians(coord2.lat - coord1.lat);
  const dLng = degreesToRadians(coord2.lng - coord1.lng);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(degreesToRadians(coord1.lat)) *
      Math.cos(degreesToRadians(coord2.lat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distance = earthRadiusMiles * c;

  return Math.round(distance * 10) / 10; // Round to 1 decimal
}

// ============================================================================
// Lodge Filtering and Analysis
// ============================================================================

function findTargetLodge(lodges: Lodge[], targetName: string): Lodge | null {
  for (const lodge of lodges) {
    if (lodge.name.toLowerCase().includes(targetName.toLowerCase())) {
      return lodge;
    }
  }
  return null;
}

function getLodgesWithinRadius(
  lodges: Lodge[],
  centerCoord: Coordinates,
  radiusMiles: number,
  excludeLodgeId?: string,
): LodgeWithDistance[] {
  const result: LodgeWithDistance[] = [];

  for (const lodge of lodges) {
    const distance = calculateDistance(centerCoord, lodge.location);

    if (distance <= radiusMiles) {
      // Skip the target lodge itself
      if (excludeLodgeId && lodge.id === excludeLodgeId) {
        continue;
      }

      // Use the first meeting time for analysis
      const parsedMeeting =
        lodge.meetings.length > 0 ? parseMeetingTime(lodge.meetings[0]) : null;

      result.push({
        lodge,
        distance,
        parsedMeeting,
      });
    }
  }

  // Sort by distance
  result.sort((a, b) => a.distance - b.distance);

  return result;
}

// ============================================================================
// Conflict Detection
// ============================================================================

function hasConflict(
  meeting1: ParsedMeetingTime,
  meeting2: ParsedMeetingTime,
  month?: string,
): boolean {
  // Check if same week and same day
  if (
    meeting1.weekOfMonth !== meeting2.weekOfMonth ||
    meeting1.dayOfWeek !== meeting2.dayOfWeek
  ) {
    return false;
  }

  // If month is specified, check exception lists
  if (month) {
    if (
      meeting1.exceptMonths.includes(month) ||
      meeting2.exceptMonths.includes(month)
    ) {
      return false; // No conflict in this month
    }
  }

  return true; // Same day/week and both meet in this month = conflict
}

function analyzeConflictsForDay(
  weekOfMonth: number,
  dayOfWeek: string,
  lodgesInRadius: LodgeWithDistance[],
): ConflictAnalysis {
  const hypotheticalMeeting: ParsedMeetingTime = {
    weekOfMonth,
    dayOfWeek,
    time: "7:30 PM", // Default time
    exceptMonths: [],
    raw: `${weekOfMonth}${getDaySuffix(weekOfMonth)} ${dayOfWeek} @ 7:30 PM`,
  };

  const conflictingLodges: LodgeWithDistance[] = [];
  const monthlyConflicts: { [month: string]: number } = {};

  // Initialize monthly conflicts
  for (const month of MONTHS) {
    monthlyConflicts[month] = 0;
  }

  for (const lodgeWithDist of lodgesInRadius) {
    if (!lodgeWithDist.parsedMeeting) continue;

    // Check year-round conflict
    if (hasConflict(hypotheticalMeeting, lodgeWithDist.parsedMeeting)) {
      conflictingLodges.push(lodgeWithDist);

      // Count conflicts per month
      for (const month of MONTHS) {
        if (
          hasConflict(hypotheticalMeeting, lodgeWithDist.parsedMeeting, month)
        ) {
          monthlyConflicts[month]++;
        }
      }
    }
  }

  // Calculate statistics
  const conflictCount = conflictingLodges.length;
  const averageDistance =
    conflictCount > 0
      ? conflictingLodges.reduce((sum, l) => sum + l.distance, 0) /
        conflictCount
      : 0;
  const nearestConflict =
    conflictCount > 0 ? conflictingLodges[0].distance : Infinity;

  // Calculate weighted conflict score (closer conflicts have more weight)
  // Using inverse distance decay: weight = 1 / (1 + distance/50)
  // A conflict at 0 miles = 1.0 weight
  // A conflict at 50 miles = 0.5 weight
  // A conflict at 150 miles = 0.25 weight
  const weightedConflictScore = conflictingLodges.reduce((sum, lodge) => {
    const weight = 1 / (1 + lodge.distance / 50);
    return sum + weight;
  }, 0);

  return {
    weekOfMonth,
    dayOfWeek,
    conflictCount,
    conflictingLodges,
    averageDistance: Math.round(averageDistance * 10) / 10,
    nearestConflict,
    monthlyConflicts,
    weightedConflictScore: Math.round(weightedConflictScore * 100) / 100,
  };
}

function getDaySuffix(day: number): string {
  if (day === 1) return "st";
  if (day === 2) return "nd";
  if (day === 3) return "rd";
  if (day === 5) return "th/Last";
  return "th";
}

// ============================================================================
// Analysis Engine
// ============================================================================

function runFullAnalysis(lodges: Lodge[], config: Config): ConflictAnalysis[] {
  // Find target lodge
  const target = findTargetLodge(lodges, config.targetLodgeName);
  if (!target) {
    throw new Error(`Lodge "${config.targetLodgeName}" not found`);
  }

  console.log(`\nTarget Lodge: ${target.name}`);
  console.log(`Location: ${target.address.city}, ${target.address.state}`);
  console.log(`Current Meeting: ${target.meetings[0]?.notes || "N/A"}`);
  if (config.radiusMiles < 10000) {
    console.log(`Search Radius: ${config.radiusMiles} miles`);
  } else {
    console.log(`Scope: All recognized lodges of the Grand Lodge of Michigan`);
  }
  if (config.excludeWeekends) {
    console.log(`Days Analyzed: Weekdays only (excluding Saturday & Sunday)`);
  }
  console.log();

  // Get all lodges within radius
  const lodgesInRadius = getLodgesWithinRadius(
    lodges,
    target.location,
    config.radiusMiles,
    target.id,
  );

  console.log(
    `Analyzing ${lodgesInRadius.length} recognized lodges of the Grand Lodge of Michigan\n`,
  );

  // Analyze all possible meeting days
  const analyses: ConflictAnalysis[] = [];
  const daysToAnalyze = config.excludeWeekends
    ? DAYS_OF_WEEK.filter((day) => day !== "Saturday" && day !== "Sunday")
    : DAYS_OF_WEEK;

  // Only analyze weeks 1-4 (monthly recurring options, exclude 5th/Last week)
  for (let week = 1; week <= 4; week++) {
    for (const day of daysToAnalyze) {
      const analysis = analyzeConflictsForDay(week, day, lodgesInRadius);
      analyses.push(analysis);
    }
  }

  // Sort by weighted conflict score (lower is better), then by raw conflict count
  analyses.sort((a, b) => {
    if (a.weightedConflictScore !== b.weightedConflictScore) {
      return a.weightedConflictScore - b.weightedConflictScore;
    }
    if (a.conflictCount !== b.conflictCount) {
      return a.conflictCount - b.conflictCount;
    }
    return b.nearestConflict - a.nearestConflict; // Farther is better
  });

  // Filter out booked dates for this specific lodge
  if (target.bookedDates && target.bookedDates.length > 0) {
    const weekNames = ["", "1st", "2nd", "3rd", "4th", "Last"];
    const bookedSet = new Set(target.bookedDates.map((d) => d.toLowerCase()));

    return analyses.filter((analysis) => {
      const dayString =
        `${weekNames[analysis.weekOfMonth]} ${analysis.dayOfWeek}`.toLowerCase();
      return !bookedSet.has(dayString);
    });
  }

  return analyses;
}

// ============================================================================
// Visualization Functions
// ============================================================================

function createConsoleBarChart(
  data: { label: string; value: number; maxValue?: number }[],
  title: string,
  maxBarWidth: number = 50,
): string {
  const maxValue = data[0].maxValue ?? Math.max(...data.map((d) => d.value));
  const lines: string[] = [];

  lines.push("");
  lines.push(title);
  lines.push("-".repeat(Math.min(80, title.length)));

  for (const item of data) {
    const barLength =
      maxValue > 0 ? Math.round((item.value / maxValue) * maxBarWidth) : 0;
    const bar = "█".repeat(barLength);
    const percentage =
      maxValue > 0 ? ((item.value / maxValue) * 100).toFixed(0) : "0";
    lines.push(
      `${item.label.padEnd(20)} ${bar} ${item.value} (${percentage}%)`,
    );
  }

  lines.push("");
  return lines.join("\n");
}

function printVisualizationsToConsole(
  analyses: ConflictAnalysis[],
  lodgesInRadius: number,
) {
  console.log("\n" + "=".repeat(80));
  console.log("VISUAL CONFLICT ANALYSIS");
  console.log("=".repeat(80));

  // Group by day of week
  const byDayOfWeek: { [day: string]: number } = {};
  DAYS_OF_WEEK.forEach((day) => {
    byDayOfWeek[day] = analyses
      .filter((a) => a.dayOfWeek === day)
      .reduce((sum, a) => sum + a.conflictCount, 0);
  });

  const dayData = DAYS_OF_WEEK.map((day) => ({
    label: day,
    value: byDayOfWeek[day],
    maxValue: lodgesInRadius * 5, // 5 weeks max
  }));

  console.log(createConsoleBarChart(dayData, "Total Conflicts by Day of Week"));

  // Group by week of month
  const byWeekOfMonth: { [week: number]: number } = {};
  for (let week = 1; week <= 5; week++) {
    byWeekOfMonth[week] = analyses
      .filter((a) => a.weekOfMonth === week)
      .reduce((sum, a) => sum + a.conflictCount, 0);
  }

  const weekData = [1, 2, 3, 4, 5].map((week) => ({
    label: week === 5 ? "Last/5th week" : `Week ${week}`,
    value: byWeekOfMonth[week],
    maxValue: lodgesInRadius * 7, // 7 days max
  }));

  console.log(
    createConsoleBarChart(weekData, "Total Conflicts by Week of Month"),
  );

  // Show conflict distribution
  const conflictBuckets = {
    "0 conflicts": 0,
    "1-5 conflicts": 0,
    "6-10 conflicts": 0,
    "11-20 conflicts": 0,
    "21+ conflicts": 0,
  };

  analyses.forEach((a) => {
    if (a.conflictCount === 0) conflictBuckets["0 conflicts"]++;
    else if (a.conflictCount <= 5) conflictBuckets["1-5 conflicts"]++;
    else if (a.conflictCount <= 10) conflictBuckets["6-10 conflicts"]++;
    else if (a.conflictCount <= 20) conflictBuckets["11-20 conflicts"]++;
    else conflictBuckets["21+ conflicts"]++;
  });

  const distributionData = Object.entries(conflictBuckets).map(
    ([label, value]) => ({
      label,
      value,
      maxValue: 35, // Max 35 slots (5 weeks × 7 days)
    }),
  );

  console.log(
    createConsoleBarChart(
      distributionData,
      "Conflict Distribution (Meeting Day Options)",
    ),
  );

  console.log("=".repeat(80) + "\n");
}

// ============================================================================
// HTML Report Generator
// ============================================================================

function generateHtmlReport(
  analyses: ConflictAnalysis[],
  targetLodge: Lodge,
  config: Config,
  lodgesInRadius: LodgeWithDistance[],
): string {
  // Prepare data for charts
  const topOptions = analyses.slice(0, 20);
  const worstOptions = analyses.slice(-10).reverse();

  // Day of week aggregation
  const dayOfWeekData: { [day: string]: number } = {};
  DAYS_OF_WEEK.forEach((day) => {
    dayOfWeekData[day] = analyses
      .filter((a) => a.dayOfWeek === day)
      .reduce((sum, a) => sum + a.conflictCount, 0);
  });

  // Week of month aggregation
  const weekOfMonthData: { [week: string]: number } = {};
  for (let week = 1; week <= 5; week++) {
    const weekLabel = week === 5 ? "Last" : `Week ${week}`;
    weekOfMonthData[weekLabel] = analyses
      .filter((a) => a.weekOfMonth === week)
      .reduce((sum, a) => sum + a.conflictCount, 0);
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Lodge Meeting Conflict Analysis - ${targetLodge.name}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;700;900&family=Source+Sans+Pro:wght@300;400;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"></script>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Source Sans Pro', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      background: linear-gradient(135deg, #f5f5f5 0%, #e8e8e8 100%);
      padding: 20px;
      color: #2c3e50;
    }
    @media print {
      body { 
        background: #ffffff; 
        padding: 0 !important;
        margin: 0 !important;
      }
      .no-print { display: none; }
    }
    .container {
      max-width: 1400px;
      margin: 0 auto;
      background: white;
      border-radius: 8px;
      box-shadow: 0 10px 40px rgba(0,0,0,0.1);
      padding: 40px;
    }
    h1 {
      text-align: center;
      font-family: 'Playfair Display', Georgia, serif;
      background: linear-gradient(135deg, #d4af37 0%, #f4d03f 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      background-clip: text;
      margin-bottom: 10px;
      font-size: 2.8em;
      font-weight: 900;
      text-transform: uppercase;
      letter-spacing: 3px;
    }
    .subtitle {
      text-align: center;
      color: #7f8c8d;
      margin-bottom: 40px;
      font-size: 1.1em;
      font-weight: bold;
    }
    .info-box {
      background: #f5f5f5;
      border: 1px solid #000000;
      padding: 20px;
      margin-bottom: 30px;
    }
    .info-box h3 {
      color: #000000;
      margin-bottom: 10px;
      font-weight: bold;
      text-transform: uppercase;
    }
    .info-row {
      display: flex;
      justify-content: space-between;
      margin: 8px 0;
      padding: 8px 0;
      border-bottom: 1px solid #e0e0e0;
    }
    .info-row:last-child { border-bottom: none; }
    .info-label {
      font-weight: 600;
      color: #555;
    }
    .chart-container {
      position: relative;
      height: 400px;
      margin: 30px 0;
      padding: 20px;
      background: #fafafa;
      border-radius: 8px;
      border: 1px solid #e8e8e8;
      box-shadow: 0 2px 8px rgba(0,0,0,0.05);
    }
    .chart-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 30px;
      margin: 30px 0;
    }
    @media (max-width: 768px) {
      .chart-row { grid-template-columns: 1fr; }
    }
    .recommendations {
      margin: 40px 0;
      page-break-inside: avoid;
    }
    .recommendations h2 {
      font-family: 'Playfair Display', Georgia, serif;
      color: #2c3e50;
      margin-bottom: 20px;
      border-bottom: 3px solid #d4af37;
      padding-bottom: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 1px;
    }
    .recommendation-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
      gap: 15px;
      margin: 20px 0;
    }
    .recommendation-card {
      background: linear-gradient(135deg, #34495e 0%, #2c3e50 100%);
      color: white;
      padding: 20px;
      border-radius: 8px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.15);
      transition: transform 0.2s, box-shadow 0.2s;
      page-break-inside: avoid;
    }
    .recommendation-card:hover {
      transform: translateY(-5px);
      box-shadow: 0 6px 20px rgba(212, 175, 55, 0.3);
    }
    .recommendation-card.best {
      background: linear-gradient(135deg, #d4af37 0%, #f4d03f 100%);
      color: #2c3e50;
      border: 2px solid #c19b2e;
    }
    .recommendation-card.worst {
      background: #f5f5f5;
      border: 2px dashed #000000;
    }
    .card-title {
      font-family: 'Playfair Display', Georgia, serif;
      font-size: 1.4em;
      font-weight: 700;
      margin-bottom: 10px;
      color: #000000;
    }
    .card-stat {
      margin: 5px 0;
      font-size: 0.95em;
      color: #000000;
    }
    .badge {
      display: inline-block;
      background: rgba(255, 255, 255, 0.25);
      color: #2c3e50;
      padding: 4px 12px;
      border-radius: 12px;
      border: 1px solid rgba(44, 62, 80, 0.3);
      font-size: 0.85em;
      margin: 5px 5px 0 0;
      font-weight: bold;
    }
    footer {
      text-align: center;
      margin-top: 40px;
      padding-top: 20px;
      border-top: 2px solid #e0e0e0;
      color: #7f8c8d;
      font-size: 0.9em;
      page-break-inside: avoid;
    }
    .perfect-badge {
      background: linear-gradient(135deg, #d4af37 0%, #f4d03f 100%);
      color: #2c3e50;
      padding: 10px 20px;
      border-radius: 20px;
      display: inline-block;
      font-weight: bold;
      margin: 10px 0;
      box-shadow: 0 4px 12px rgba(212, 175, 55, 0.3);
    }
    .map-section {
      margin: 40px 0;
      page-break-inside: avoid;
    }
    .map-section h2 {
      font-family: 'Playfair Display', Georgia, serif;
      color: #2c3e50;
      margin-bottom: 15px;
      border-bottom: 3px solid #d4af37;
      padding-bottom: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 1px;
    }
    #map {
      height: 600px;
      width: 100%;
      border-radius: 8px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.1);
      border: 1px solid #e0e0e0;
      margin-top: 15px;
    }
    .map-legend {
      display: flex;
      gap: 20px;
      margin: 15px 0;
      flex-wrap: wrap;
    }
    .legend-item {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 0.9em;
    }
    .legend-marker {
      width: 20px;
      height: 20px;
      border-radius: 50%;
      border: 2px solid #000000;
      display: inline-block;
    }
    .legend-marker.target {
      background: #dc3545;
    }
    .legend-marker.no-conflict {
      background: #28a745;
    }
    .legend-marker.conflict {
      background: #ffc107;
    }
    .custom-marker {
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
      color-adjust: exact;
    }
    .custom-marker > div {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      color-adjust: exact !important;
    }
    @media print {
      * {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
        color-adjust: exact !important;
      }
      body {
        padding: 0 !important;
        margin: 0 !important;
      }
      .container {
        max-width: 100% !important;
        width: 100% !important;
        padding: 10px !important;
        margin: 0 !important;
        box-shadow: none !important;
      }
      #map { 
        height: 400px !important; 
        width: 100% !important;
        max-width: 100% !important;
        margin: 0 auto !important;
        page-break-inside: avoid;
        box-sizing: border-box !important;
      }
      #map * {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
        color-adjust: exact !important;
      }
      .leaflet-marker-icon,
      .custom-marker,
      .custom-marker > div {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
        color-adjust: exact !important;
      }
      .map-section {
        width: 100% !important;
        max-width: 100% !important;
        margin: 15px 0 !important;
        padding: 0 !important;
        page-break-inside: avoid;
        box-sizing: border-box !important;
      }
      .map-legend {
        font-size: 0.8em !important;
      }
      .chart-container {
        height: 300px !important;
      }
      .recommendation-grid {
        grid-template-columns: repeat(2, 1fr) !important;
        gap: 10px !important;
      }
    }
    .purpose-section {
      background: linear-gradient(135deg, #fff9e6 0%, #fef5e7 100%);
      border-radius: 8px;
      padding: 25px;
      margin: 30px 0;
      page-break-inside: avoid;
      box-shadow: 0 2px 8px rgba(212, 175, 55, 0.15);
      border-left: 5px solid #d4af37;
    }
    .purpose-section h2 {
      font-family: 'Playfair Display', Georgia, serif;
      color: #2c3e50;
      margin-bottom: 15px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 1px;
    }
    .purpose-section p {
      margin: 10px 0;
      line-height: 1.6;
      text-align: justify;
    }
    .methodology-section {
      background: #ffffff;
      border: 1px solid #e0e0e0;
      border-radius: 8px;
      padding: 25px;
      margin: 30px 0;
      page-break-inside: avoid;
      box-shadow: 0 2px 8px rgba(0,0,0,0.05);
    }
    .methodology-section h2 {
      font-family: 'Playfair Display', Georgia, serif;
      color: #2c3e50;
      margin-bottom: 15px;
      border-bottom: 3px solid #d4af37;
      padding-bottom: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 1px;
    }
    .methodology-section h3 {
      font-family: 'Playfair Display', Georgia, serif;
      color: #34495e;
      margin: 20px 0 10px 0;
      font-weight: 700;
      font-size: 1.2em;
    }
    .methodology-section p, .methodology-section ul {
      margin: 10px 0;
      line-height: 1.6;
    }
    .methodology-section ul {
      margin-left: 30px;
    }
    .methodology-section li {
      margin: 8px 0;
    }
    .formula-box {
      background: linear-gradient(135deg, #fafafa 0%, #f5f5f5 100%);
      border: 2px solid #d4af37;
      border-radius: 8px;
      padding: 15px;
      margin: 15px 0;
      font-family: 'Courier New', monospace;
      text-align: center;
      font-size: 1.1em;
      box-shadow: 0 2px 8px rgba(212, 175, 55, 0.15);
    }
  </style>
</head>
<body>
  <div class="container">
    <h1>Lodge Meeting Conflict Analysis</h1>
    <div class="subtitle">Supporting Better Inter-Lodge Visitation & Cooperation</div>
    
    <div class="purpose-section">
      <h2>Purpose & Overview</h2>
      <p>
        <strong>The Challenge:</strong> Meeting day conflicts between lodges create barriers to inter-lodge visitation, 
        fellowship, and cooperation. Brethren with memberships in multiple lodges face difficult choices, and proximity 
        conflicts limit opportunities to strengthen fraternal ties across the jurisdiction.
      </p>
      <p>
        <strong>This Analysis:</strong> We examined scheduling patterns across all 243 recognized lodges, analyzing 20 
        possible meeting day options (1st-4th week, Monday-Friday). The analysis considers both the number of conflicts 
        and geographic proximity, since conflicts with nearby lodges have greater impact on visitation opportunities. 
        <strong>Results show several options that eliminate all identified same-day conflicts</strong> in the current dataset.
      </p>
      <p>
        <strong>Key Finding:</strong> Geographic proximity matters significantly. A scheduling conflict with a lodge 5 miles 
        away affects visitation opportunities far more than a conflict 250 miles away. The scoring system accounts for this, 
        helping identify changes that would most benefit your members' ability to visit and participate throughout the district.
      </p>
      <p>
        <strong>Important Note:</strong> This report provides discussion material to support informed decision-making. 
        Any meeting day changes should be thoroughly discussed among the membership, considering not only scheduling data 
        but also the specific needs, traditions, and circumstances of your lodge.
      </p>
    </div>

    <div class="methodology-section">
      <h2>Analysis Methodology</h2>
      
      <h3>1. Data Collection & Processing</h3>
      <p>
        <strong>Scope:</strong> 243 lodges analyzed (98.77% data quality). A conflict occurs when two lodges 
        meet the same week and day of the month (e.g., both meet 2nd Wednesday).
      </p>
      <ul>
        <li><strong>Seasonal Adjustments:</strong> Accounts for summer breaks and exception months (e.g., "except July, August")</li>
        <li><strong>Schedule Normalization:</strong> Standardizes "Last" and "5th" week variations for consistency</li>
        <li><strong>Monthly Analysis:</strong> Calculates conflicts month-by-month to capture seasonal patterns</li>
        <li><strong>Comprehensive Review:</strong> 20 meeting day options analyzed (1st-4th week × weekdays)</li>
      </ul>

      <h3>2. Meeting Day Exclusions</h3>
      <p>
        <strong>Why exclude certain options?</strong> To focus on practical, sustainable meeting schedules:
      </p>
      <ul>
        <li><strong>Weekends Excluded:</strong> Weekend meetings often face attendance challenges due to family 
        commitments, travel plans, and social obligations. Analysis focuses on weekday options that traditionally 
        support more consistent attendance and member participation.</li>
        <li><strong>5th Week Excluded:</strong> These meetings occur irregularly (only certain months), creating 
        schedule unpredictability. Members may forget or miss meetings when they don't follow a consistent monthly pattern. 
        Analysis focuses on 1st-4th week options that occur reliably every month.</li>
      </ul>
      <p>
        <strong>Result:</strong> Analysis concentrates on meeting day options most likely to support consistent 
        attendance, predictable schedules, and sustainable member participation over the long term.
      </p>

      <h3>3. Distance-Weighted Scoring</h3>
      <p>
        <strong>Why Distance Matters:</strong> Not all conflicts affect visitation equally. A conflict with a lodge 
        5 miles away has far greater impact than one 250 miles away—members are much more likely to visit, hold 
        affiliations with, or attend events at nearby lodges.
      </p>
      
      <div class="formula-box">
        Impact Weight = 1 / (1 + Distance ÷ 50)
      </div>
      
      <p><strong>What This Means for Your Lodge:</strong></p>
      <ul>
        <li><strong>Same Building (0 mi):</strong> Weight = 1.00 (full impact—direct scheduling concern)</li>
        <li><strong>Nearby (25 mi):</strong> Weight = 0.67 (high impact—easy distance for regular visitation)</li>
        <li><strong>Regional (50 mi):</strong> Weight = 0.50 (moderate impact—occasional visits likely)</li>
        <li><strong>Distant (100+ mi):</strong> Weight ≤ 0.33 (lower impact—less frequent visitation overlap)</li>
      </ul>
      
      <p>
        <strong>The Weighted Conflict Score</strong> combines all individual conflict weights into a single number. 
        Lower scores indicate fewer and more distant conflicts, suggesting better opportunities for visitation and 
        inter-lodge cooperation.
      </p>

      <h3>4. Ranking Criteria</h3>
      <p>
        <strong>How options are ordered:</strong>
      </p>
      <ol style="margin-left: 30px;">
        <li><strong>Primary Factor:</strong> Weighted Conflict Score (lower = fewer nearby conflicts)</li>
        <li><strong>Tiebreaker #1:</strong> Raw Conflict Count (total number of conflicting lodges)</li>
        <li><strong>Tiebreaker #2:</strong> Distance to Nearest Conflict (buffer from closest overlap)</li>
      </ol>
      <p>
        <strong>Result:</strong> This ranking identifies meeting days that would minimize scheduling conflicts with 
        other lodges, particularly those nearby where visitation and cooperation opportunities are greatest. Options 
        with zero conflicts rank highest, followed by those with minimal or distant conflicts.
      </p>
    </div>

    <div class="purpose-section">
      <h2>Beyond the Numbers: Strengthening Fraternal Ties</h2>
      <p>
        While this analysis focuses on scheduling data, the real purpose extends beyond statistics. Many brethren today 
        maintain memberships, friendships, and affiliations across multiple lodges and appendant bodies. Reducing scheduling 
        conflicts strengthens opportunities for visitation, mentorship, fellowship, and active participation throughout 
        the jurisdiction.
      </p>
      <p>
        Meeting day changes aren't just about calendars—they're about making it easier for brethren to support one another, 
        attend degrees, participate in district events, and build the kind of strong fraternal bonds that sustain our Craft 
        across generations.
      </p>
    </div>

    <div class="methodology-section">
      <h2>Potential Benefits Beyond Visitation</h2>
      <p>
        Addressing meeting day conflicts may create positive effects throughout lodge operations and member engagement:
      </p>
      <ul>
        <li><strong>Improved Degree Attendance:</strong> Easier for officers and members from other lodges to assist with degree work</li>
        <li><strong>Enhanced Officer Cooperation:</strong> District officers and mentors can attend multiple lodges without conflicts</li>
        <li><strong>Stronger Joint Events:</strong> Simplified planning for district meetings, education programs, and social gatherings</li>
        <li><strong>Better District Relationships:</strong> More opportunities for brethren to build connections across lodge lines</li>
        <li><strong>Reduced Member Burnout:</strong> Active members with plural memberships face fewer scheduling conflicts</li>
        <li><strong>Dual Membership Support:</strong> Members can more easily maintain active participation in multiple lodges</li>
        <li><strong>Inter-Lodge Assistance:</strong> Easier for healthy lodges to support struggling lodges with attendance and assistance</li>
        <li><strong>Appendant Body Coordination:</strong> Reduced conflicts with York Rite, Scottish Rite, and Shrine schedules</li>
      </ul>
      <p>
        These benefits compound over time, potentially strengthening lodge health and member engagement across the district 
        and jurisdiction. Meeting day optimization becomes not just a scheduling adjustment, but a long-term investment in 
        fraternal cooperation and lodge vitality.
      </p>
    </div>
    
    <div class="info-box">
      <h3>Target Lodge Information</h3>
      <div class="info-row">
        <span class="info-label">Lodge Name:</span>
        <span>${targetLodge.name}</span>
      </div>
      <div class="info-row">
        <span class="info-label">Location:</span>
        <span>${targetLodge.address.city}, ${targetLodge.address.state}</span>
      </div>
      <div class="info-row">
        <span class="info-label">Current Meeting:</span>
        <span>${targetLodge.meetings[0]?.notes || "N/A"}</span>
      </div>
      <div class="info-row">
        <span class="info-label">Search Scope:</span>
        <span>${config.radiusMiles < 10000 ? config.radiusMiles + " miles radius" : "All recognized lodges of the Grand Lodge of Michigan"}</span>
      </div>
      <div class="info-row">
        <span class="info-label">Lodges Analyzed:</span>
        <span>${lodgesInRadius.length} lodges</span>
      </div>
      ${
        targetLodge.location?.lat && targetLodge.location?.lng
          ? `
      <div class="info-row">
        <span class="info-label">Coordinates:</span>
        <span>${targetLodge.location.lat.toFixed(5)}, ${targetLodge.location.lng.toFixed(5)}</span>
      </div>
      `
          : ""
      }
    </div>

    ${(() => {
      // Find current meeting day analysis
      if (!targetLodge.meetings || targetLodge.meetings.length === 0) return "";

      const meetingParsed = parseMeetingTime(targetLodge.meetings[0]);
      if (!meetingParsed) return "";

      const currentAnalysis = analyses.find(
        (a) =>
          a.weekOfMonth === meetingParsed.weekOfMonth &&
          a.dayOfWeek === meetingParsed.dayOfWeek,
      );

      if (!currentAnalysis) return "";

      const bestAnalysis = analyses[0];
      const currentDayOption = formatDayOption(currentAnalysis);
      const bestDayOption = formatDayOption(bestAnalysis);

      // Get nearby conflicts (within 50 miles)
      const nearbyConflicts = currentAnalysis.conflictingLodges
        .filter((c) => c.distance <= 50)
        .sort((a, b) => a.distance - b.distance)
        .slice(0, 5);

      // Determine risk level
      let riskLevel = "LOW";
      let riskColor = "#28a745";
      let riskBg = "#d4edda";

      if (currentAnalysis.weightedConflictScore >= 5) {
        riskLevel = "HIGH";
        riskColor = "#dc3545";
        riskBg = "#f8d7da";
      } else if (currentAnalysis.weightedConflictScore >= 2) {
        riskLevel = "MODERATE";
        riskColor = "#ffc107";
        riskBg = "#fff3cd";
      }

      const improvementPercent =
        currentAnalysis.weightedConflictScore > 0
          ? (
              ((currentAnalysis.weightedConflictScore -
                bestAnalysis.weightedConflictScore) /
                currentAnalysis.weightedConflictScore) *
              100
            ).toFixed(0)
          : "0";

      const currentRank = analyses.indexOf(currentAnalysis) + 1;
      const improvementMessage =
        Number(improvementPercent) > 0
          ? '<div style="margin-top: 10px; padding: 10px; background: rgba(44, 62, 80, 0.1); border-radius: 5px; color: #2c3e50; font-weight: bold;">Potential ' +
            improvementPercent +
            "% reduction in weighted conflict score</div>"
          : "";

      const nearbyConflictsHtml =
        nearbyConflicts.length > 0
          ? '<div style="margin-top: 20px;"><h3 style="font-family: \'Playfair Display\', Georgia, serif; color: #2c3e50; font-size: 1.1em; margin-bottom: 10px;">⚠️ Nearby Lodges with Same Meeting Day (Within 50 Miles)</h3><div style="background: white; border: 2px solid #e0e0e0; border-radius: 8px; padding: 15px;"><p style="margin-bottom: 10px; color: #555; font-size: 0.95em;"><strong>Geographic Context:</strong> These nearby lodges share your current meeting day. Members are more likely to visit, hold affiliations with, or attend events at lodges within easy driving distance. Resolving these specific conflicts may create the greatest opportunities for enhanced visitation and fraternal cooperation.</p><ul style="list-style: none; padding: 0;">' +
            nearbyConflicts
              .map((c) => {
                const weight = 1 / (1 + c.distance / 50);
                return (
                  '<li style="margin: 8px 0; padding: 10px; background: #f8f9fa; border-left: 4px solid ' +
                  riskColor +
                  '; border-radius: 4px;"><strong>' +
                  c.lodge.name +
                  "</strong> - " +
                  c.lodge.address.city +
                  ", " +
                  c.lodge.address.state +
                  '<br><span style="color: #666; font-size: 0.9em;">' +
                  c.lodge.meetings[0]?.notes +
                  " • Distance: " +
                  Math.round(c.distance) +
                  " miles • Proximity Weight: " +
                  weight.toFixed(2) +
                  "</span></li>"
                );
              })
              .join("") +
            "</ul></div></div>"
          : "";

      const interpretationMessage =
        currentAnalysis.weightedConflictScore > 0
          ? "<strong>Discussion Point:</strong> Changing to " +
            bestDayOption +
            " would eliminate " +
            (currentAnalysis.conflictCount - bestAnalysis.conflictCount) +
            " same-day conflicts and reduce the weighted conflict score by " +
            improvementPercent +
            "%. This could expand opportunities for inter-lodge visitation, degree assistance, and fraternal cooperation. However, other factors like member work schedules, family obligations, and lodge traditions should be considered in any final decision."
          : "<strong>Current Status:</strong> Your meeting day has zero same-day conflicts in the current dataset\u2014an excellent position for supporting visitation. No immediate change appears necessary from a scheduling conflict perspective.";

      return (
        '<div style="background: ' +
        riskBg +
        "; border: 3px solid " +
        riskColor +
        "; border-radius: 8px; padding: 25px; margin: 30px 0; page-break-inside: avoid;\"><h2 style=\"font-family: 'Playfair Display', Georgia, serif; color: " +
        riskColor +
        '; margin-bottom: 15px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px;">Current Meeting Day Analysis</h2><div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin: 20px 0;"><div><h3 style="font-family: \'Playfair Display\', Georgia, serif; color: #2c3e50; font-size: 1.1em; margin-bottom: 10px;">Your Current Schedule</h3><div style="background: white; border: 2px solid #e0e0e0; border-radius: 8px; padding: 15px;"><div style="font-size: 1.3em; font-weight: bold; color: #2c3e50; margin-bottom: 10px;">' +
        currentDayOption +
        '</div><div style="margin: 8px 0; color: #555;"><strong>Conflict Level:</strong> <span style="color: ' +
        riskColor +
        '; font-weight: bold; font-size: 1.1em;">' +
        riskLevel +
        '</span></div><div style="margin: 8px 0;"><strong>Same-Day Conflicts:</strong> ' +
        currentAnalysis.conflictCount +
        " lodges (" +
        ((currentAnalysis.conflictCount / lodgesInRadius.length) * 100).toFixed(
          1,
        ) +
        '%)</div><div style="margin: 8px 0;"><strong>Weighted Score:</strong> ' +
        currentAnalysis.weightedConflictScore.toFixed(2) +
        '</div><div style="margin: 8px 0;"><strong>Nearest Conflict:</strong> ' +
        (currentAnalysis.nearestConflict === Infinity
          ? "N/A"
          : Math.round(currentAnalysis.nearestConflict) + " miles") +
        '</div></div></div><div><h3 style="font-family: \'Playfair Display\', Georgia, serif; color: #2c3e50; font-size: 1.1em; margin-bottom: 10px;">Lowest-Conflict Option</h3><div style="background: linear-gradient(135deg, #d4af37 0%, #f4d03f 100%); border: 2px solid #c19b2e; border-radius: 8px; padding: 15px;"><div style="font-size: 1.3em; font-weight: bold; color: #2c3e50; margin-bottom: 10px;">' +
        bestDayOption +
        '</div><div style="margin: 8px 0; color: #2c3e50;"><strong>Same-Day Conflicts:</strong> ' +
        bestAnalysis.conflictCount +
        ' lodges</div><div style="margin: 8px 0; color: #2c3e50;"><strong>Weighted Score:</strong> ' +
        bestAnalysis.weightedConflictScore.toFixed(2) +
        '</div><div style="margin: 8px 0; color: #2c3e50;"><strong>Nearest Conflict:</strong> ' +
        (bestAnalysis.nearestConflict === Infinity
          ? "N/A"
          : Math.round(bestAnalysis.nearestConflict) + " miles") +
        "</div>" +
        improvementMessage +
        "</div></div></div>" +
        nearbyConflictsHtml +
        '<div style="margin-top: 15px; padding: 15px; background: white; border-radius: 8px; border: 1px solid #e0e0e0;">' +
        interpretationMessage +
        " Current ranking: <strong>#" +
        currentRank +
        " of " +
        analyses.length +
        "</strong> options analyzed.</div></div>"
      );
    })()}

    <div class="map-section">
      <h2>Geographic Distribution Analysis</h2>
      <div class="info-box" style="margin-bottom: 20px;">
        ${(() => {
          const distances = lodgesInRadius
            .filter((l) => l.distance !== undefined)
            .map((l) => l.distance);
          if (distances.length === 0)
            return "<p>No distance data available</p>";

          const avgDist = (
            distances.reduce((a, b) => a + b, 0) / distances.length
          ).toFixed(1);
          const minDist = Math.min(...distances).toFixed(1);
          const maxDist = Math.max(...distances).toFixed(1);

          const within25 = distances.filter((d) => d <= 25).length;
          const within50 = distances.filter((d) => d <= 50).length;
          const within100 = distances.filter((d) => d <= 100).length;
          const within200 = distances.filter((d) => d <= 200).length;
          const within300 = distances.filter((d) => d <= 300).length;
          const over300 = distances.filter((d) => d > 300).length;

          return `
            <div class="info-row">
              <span class="info-label">Average Distance:</span>
              <span>${avgDist} miles</span>
            </div>
            <div class="info-row">
              <span class="info-label">Distance Range:</span>
              <span>${minDist} - ${maxDist} miles</span>
            </div>
            <div class="info-row">
              <span class="info-label">Within 25 miles:</span>
              <span>${within25} lodges (${((within25 / distances.length) * 100).toFixed(1)}%)</span>
            </div>
            <div class="info-row">
              <span class="info-label">Within 50 miles:</span>
              <span>${within50} lodges (${((within50 / distances.length) * 100).toFixed(1)}%)</span>
            </div>
            <div class="info-row">
              <span class="info-label">Within 100 miles:</span>
              <span>${within100} lodges (${((within100 / distances.length) * 100).toFixed(1)}%)</span>
            </div>
            <div class="info-row">
              <span class="info-label">Within 200 miles:</span>
              <span>${within200} lodges (${((within200 / distances.length) * 100).toFixed(1)}%)</span>
            </div>
            <div class="info-row">
              <span class="info-label">Within 300 miles:</span>
              <span>${within300} lodges (${((within300 / distances.length) * 100).toFixed(1)}%)</span>
            </div>
            <div class="info-row">
              <span class="info-label">Over 300 miles:</span>
              <span>${over300} lodges (${((over300 / distances.length) * 100).toFixed(1)}%)</span>
            </div>
          `;
        })()}
      </div>
    </div>

    <div class="map-section">
      <h2>Interactive Lodge Location Map</h2>
      <div class="map-legend">
        <div class="legend-item"><span class="legend-marker target"></span> Target Lodge (${targetLodge.name})</div>
        <div class="legend-item"><span class="legend-marker no-conflict"></span> No Conflict with Best Option (${formatDayOption(analyses[0])})</div>
        <div class="legend-item"><span class="legend-marker conflict"></span> Conflicts with Best Option</div>
      </div>
      <div id="map"></div>
    </div>

    <div class="recommendations">
      <h2>Analysis Results: Options Worth Discussing</h2>
      <p style="margin: 10px 0; font-size: 0.9em; color: #333;">
        <strong>Understanding the Rankings:</strong> Options are ranked by <em>weighted conflict score</em>\u2014lower scores mean fewer 
        and more distant conflicts. A score of <strong>0.00 = zero same-day conflicts</strong> in the current dataset. Scores under 2.0 
        represent minimal conflicts, mostly with distant lodges. <strong>The analysis identifies several low-conflict options</strong> that 
        may be worth considering, depending on your lodge's specific needs, member preferences, and traditions.
      </p>
      <p style="margin: 10px 0; font-size: 0.85em; color: #666; font-style: italic;">
        Note: This analysis focuses on same-day conflicts. Other important factors\u2014such as member work schedules, family obligations, 
        travel patterns, officer availability, and lodge traditions\u2014should be thoroughly discussed before making any meeting day changes.
      </p>
      ${topOptions[0].weightedConflictScore === 0 ? '<div class="perfect-badge">Multiple Options with Zero Same-Day Conflicts Found</div>' : ""}
      <div class="recommendation-grid">
        ${topOptions
          .slice(0, 20)
          .map((analysis, idx) => {
            const dayOption = formatDayOption(analysis);
            const percentage = (
              (analysis.conflictCount / lodgesInRadius.length) *
              100
            ).toFixed(1);
            return `
            <div class="recommendation-card best">
              <div class="card-title">#${idx + 1} ${dayOption}</div>
              <div class="card-stat">Raw Conflicts: ${analysis.conflictCount} (${percentage}%)</div>
              <div class="card-stat">Weighted Score: ${analysis.weightedConflictScore.toFixed(2)}</div>
              <div class="card-stat">Avg Distance: ${analysis.averageDistance === 0 ? "N/A" : Math.round(analysis.averageDistance) + " mi"}</div>
              <div class="card-stat">Nearest: ${analysis.nearestConflict === Infinity ? "N/A" : Math.round(analysis.nearestConflict) + " mi"}</div>
              ${analysis.weightedConflictScore === 0 ? '<span class="badge">ZERO CONFLICTS</span>' : ""}
            </div>
          `;
          })
          .join("")}
      </div>
    </div>

    <div class="chart-row">
      <div class="chart-container">
        <canvas id="dayOfWeekChart"></canvas>
      </div>
      <div class="chart-container">
        <canvas id="weekOfMonthChart"></canvas>
      </div>
    </div>



    <footer>
      ${(() => {
        const zeroConflictOptions = topOptions.filter(
          (a) => a.weightedConflictScore === 0,
        ).length;
        const lowConflictOptions = topOptions.filter(
          (a) => a.weightedConflictScore > 0 && a.weightedConflictScore < 2,
        ).length;
        const bestScore = topOptions[0].weightedConflictScore;
        const worstScore =
          topOptions[topOptions.length - 1].weightedConflictScore;
        const scoreImprovement =
          worstScore > 0
            ? (((worstScore - bestScore) / worstScore) * 100).toFixed(0)
            : 0;

        return `
          <div style="margin-bottom: 15px; padding: 20px; background: linear-gradient(135deg, #fafafa 0%, #f0f0f0 100%); border-radius: 8px; border: 1px solid #d4af37;">
            <div style="font-weight: bold; font-size: 1.1em; margin-bottom: 10px; color: #2c3e50;">Analysis Summary</div>
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 15px; text-align: left; color: #34495e;">
              <div><strong>Zero-Conflict Options:</strong> ${zeroConflictOptions} of ${topOptions.length}</div>
              <div><strong>Low-Conflict Options:</strong> ${lowConflictOptions} (score < 2.0)</div>
              <div><strong>Score Range:</strong> ${bestScore.toFixed(2)} to ${worstScore.toFixed(2)}</div>
              <div><strong>Report Generated:</strong> ${new Date().toLocaleString()}</div>
            </div>
          </div>
        `;
      })()}
      <div style="margin-top: 15px; padding-top: 15px; border-top: 1px solid #ddd; text-align: center;">
        <span style="color: #7f8c8d;">© 2026 Christopher Hernandez • <a href="https://skate.dev/" target="_blank" style="color: #d4af37; text-decoration: none;">skate.dev</a></span>
      </div>
    </footer>
  </div>

  <script>
    const chartOptions = {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false }
      }
    };

    // Day of Week Chart
    new Chart(document.getElementById('dayOfWeekChart'), {
      type: 'bar',
      data: {
        labels: ${JSON.stringify(DAYS_OF_WEEK)},
        datasets: [{
          label: 'Total Conflicts',
          data: ${JSON.stringify(DAYS_OF_WEEK.map((day) => dayOfWeekData[day]))},
          backgroundColor: 'rgba(102, 126, 234, 0.7)',
          borderColor: 'rgba(102, 126, 234, 1)',
          borderWidth: 2
        }]
      },
      options: {
        ...chartOptions,
        plugins: {
          ...chartOptions.plugins,
          title: { display: true, text: '📅 Total Conflicts by Day of Week', font: { size: 16 } }
        },
        scales: {
          y: { beginAtZero: true, title: { display: true, text: 'Number of Conflicts' } }
        }
      }
    });

    // Week of Month Chart
    new Chart(document.getElementById('weekOfMonthChart'), {
      type: 'bar',
      data: {
        labels: ['Week 1', 'Week 2', 'Week 3', 'Week 4', 'Last'],
        datasets: [{
          label: 'Total Conflicts',
          data: ${JSON.stringify([1, 2, 3, 4, 5].map((w) => weekOfMonthData[w === 5 ? "Last" : `Week ${w}`]))},
          backgroundColor: 'rgba(118, 75, 162, 0.7)',
          borderColor: 'rgba(118, 75, 162, 1)',
          borderWidth: 2
        }]
      },
      options: {
        ...chartOptions,
        plugins: {
          ...chartOptions.plugins,
          title: { display: true, text: '📊 Total Conflicts by Week of Month', font: { size: 16 } }
        },
        scales: {
          y: { beginAtZero: true, title: { display: true, text: 'Number of Conflicts' } }
        }
      }
    });

    // Target lodge coordinates
    const targetLat = ${targetLodge.location.lat};
    const targetLon = ${targetLodge.location.lng};
    const targetLodgeId = "${targetLodge.id}";

    // Initialize Map
    const map = L.map('map');
    
    // Add OpenStreetMap tile layer
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19
    }).addTo(map);

    // Get conflicting lodges for the best option
    const bestOption = ${JSON.stringify(analyses[0])};
    const conflictingLodgeIds = new Set(bestOption.conflictingLodges.map(l => l.lodge.id));

    // All lodges data
    const allLodges = ${JSON.stringify(
      lodgesInRadius
        .filter((l) => l.lodge?.location?.lat && l.lodge?.location?.lng)
        .map((l) => ({
          name: l.lodge.name,
          id: l.lodge.id,
          city: l.lodge.address.city,
          state: l.lodge.address.state,
          notes: l.lodge.meetings[0]?.notes,
          lat: l.lodge.location.lat,
          lon: l.lodge.location.lng,
          distance: l.distance,
        })),
    )};

    // Calculate bounds to fit all lodges plus target lodge
    const allCoords = [
      [targetLat, targetLon],
      ...allLodges.map(l => [l.lat, l.lon])
    ];
    
    // Function to fit map bounds
    function fitMapBounds() {
      if (allCoords.length > 0) {
        const bounds = L.latLngBounds(allCoords);
        map.fitBounds(bounds, { padding: [30, 30] });
      } else {
        map.setView([targetLat, targetLon], 7);
      }
    }
    
    // Initial bounds fit
    fitMapBounds();
    
    // Handle print events to recalculate map view
    window.addEventListener('beforeprint', function() {
      setTimeout(function() {
        map.invalidateSize();
        fitMapBounds();
      }, 100);
    });
    
    window.addEventListener('afterprint', function() {
      setTimeout(function() {
        map.invalidateSize();
        fitMapBounds();
      }, 100);
    });

    // Target lodge marker (red)
    const targetIcon = L.divIcon({
      className: 'custom-marker',
      html: '<div style="background-color: #dc3545; width: 24px; height: 24px; border-radius: 50%; border: 3px solid #000; box-shadow: 0 0 10px rgba(0,0,0,0.5);"></div>',
      iconSize: [24, 24],
      iconAnchor: [12, 12]
    });

    L.marker([targetLat, targetLon], { icon: targetIcon })
      .bindPopup('<b>${targetLodge.name.replace(/'/g, "\\'")}</b><br>${targetLodge.address.city}, ${targetLodge.address.state}<br>${(targetLodge.meetings[0]?.notes || "N/A").replace(/'/g, "\\'")}<br><i>Target Lodge</i>')
      .addTo(map);

    // Add markers for all other lodges
    allLodges.forEach(lodge => {
      if (lodge.id === targetLodgeId) return; // Skip target lodge

      const isConflict = conflictingLodgeIds.has(lodge.id);
      const color = isConflict ? '#ffc107' : '#28a745'; // Orange for conflicts, green for no conflict

      const icon = L.divIcon({
        className: 'custom-marker',
        html: \`<div style="background-color: \${color}; width: 14px; height: 14px; border-radius: 50%; border: 2px solid #000;"></div>\`,
        iconSize: [14, 14],
        iconAnchor: [7, 7]
      });

      const status = isConflict ? 'Conflicts with best option' : 'No conflict with best option';
      L.marker([lodge.lat, lodge.lon], { icon: icon })
        .bindPopup(\`<b>\${lodge.name}</b><br>\${lodge.city}, \${lodge.state}<br>\${lodge.notes}<br><i>\${Math.round(lodge.distance)} mi away</i><br><span style="color: \${isConflict ? '#ff8800' : '#008800'}">\${status}</span>\`)
        .addTo(map);
    });


  </script>
</body>
</html>`;

  return html;
}

// ============================================================================
// Output Formatters
// ============================================================================

function formatDayOption(analysis: ConflictAnalysis): string {
  const weekStr =
    analysis.weekOfMonth === 5
      ? "Last"
      : `${analysis.weekOfMonth}${getDaySuffix(analysis.weekOfMonth)}`;
  return `${weekStr} ${analysis.dayOfWeek}`;
}

function printConsoleReport(
  analyses: ConflictAnalysis[],
  lodgesInRadius: number,
) {
  console.log("=".repeat(80));
  console.log("LODGE MEETING CONFLICT ANALYSIS");
  console.log("=".repeat(80));

  // Show top 20 best options
  console.log("\nTOP 20 RECOMMENDED MEETING DAYS (Weighted by Distance):\n");
  console.log("Note: Nearby conflicts weighted higher than distant ones\n");

  for (let i = 0; i < Math.min(20, analyses.length); i++) {
    const analysis = analyses[i];
    const dayOption = formatDayOption(analysis);
    const percentage = (
      (analysis.conflictCount / lodgesInRadius) *
      100
    ).toFixed(1);
    const weightedScore = analysis.weightedConflictScore.toFixed(2);

    console.log(
      `${i + 1}. ${dayOption.padEnd(20)} | Raw: ${analysis.conflictCount.toString().padStart(3)} (${percentage}%) | Weighted: ${weightedScore.padStart(6)} | Nearest: ${analysis.nearestConflict === Infinity ? "N/A" : Math.round(analysis.nearestConflict) + " mi"}`,
    );
  }

  // Show top 5 worst options
  console.log("\nTOP 5 MOST CONGESTED MEETING DAYS:\n");

  const worst = analyses.slice(-5).reverse();
  for (let i = 0; i < worst.length; i++) {
    const analysis = worst[i];
    const dayOption = formatDayOption(analysis);
    const percentage = (
      (analysis.conflictCount / lodgesInRadius) *
      100
    ).toFixed(1);

    console.log(
      `${i + 1}. ${dayOption.padEnd(20)} | Conflicts: ${analysis.conflictCount.toString().padStart(3)} (${percentage}%) | Nearest: ${analysis.nearestConflict === Infinity ? "N/A" : analysis.nearestConflict + " mi"}`,
    );
  }

  // Show detailed info for best option
  if (analyses.length > 0 && analyses[0].conflictCount === 0) {
    console.log("\nPERFECT OPTION FOUND!");
    console.log(
      `\n${formatDayOption(analyses[0])} has ZERO conflicts within the analysis scope!\n`,
    );
  } else if (analyses.length > 0) {
    const best = analyses[0];
    console.log(
      `\nDETAILED ANALYSIS FOR BEST OPTION: ${formatDayOption(best)}\n`,
    );
    console.log(`Total Conflicts: ${best.conflictCount}`);
    console.log(`Average Distance to Conflicts: ${best.averageDistance} miles`);
    console.log(`Nearest Conflicting Lodge: ${best.nearestConflict} miles\n`);

    if (
      best.conflictingLodges.length > 0 &&
      best.conflictingLodges.length <= 10
    ) {
      console.log("Conflicting Lodges:");
      for (const conflict of best.conflictingLodges) {
        console.log(
          `  - ${conflict.lodge.name} - ${conflict.lodge.address.city} (${conflict.distance} mi)`,
        );
        console.log(`    Meets: ${conflict.lodge.meetings[0]?.notes || "N/A"}`);
      }
    }
  }

  console.log("\n" + "=".repeat(80) + "\n");
}

function exportToCsv(analyses: ConflictAnalysis[], outputPath: string) {
  const headers = [
    "Rank",
    "Meeting Day",
    "Week of Month",
    "Day of Week",
    "Conflict Count",
    "Weighted Score",
    "Conflict Percentage",
    "Average Distance",
    "Nearest Conflict",
    "January Conflicts",
    "February Conflicts",
    "March Conflicts",
    "April Conflicts",
    "May Conflicts",
    "June Conflicts",
    "July Conflicts",
    "August Conflicts",
    "September Conflicts",
    "October Conflicts",
    "November Conflicts",
    "December Conflicts",
  ];

  const rows = analyses.map((analysis, index) => {
    const dayOption = formatDayOption(analysis);
    return [
      index + 1,
      dayOption,
      analysis.weekOfMonth,
      analysis.dayOfWeek,
      analysis.conflictCount,
      analysis.weightedConflictScore.toFixed(2),
      ((analysis.conflictCount / analyses.length) * 100).toFixed(2),
      analysis.averageDistance,
      analysis.nearestConflict === Infinity ? "N/A" : analysis.nearestConflict,
      ...MONTHS.map((month) => analysis.monthlyConflicts[month]),
    ];
  });

  const csvContent = [
    headers.join(","),
    ...rows.map((row) => row.join(",")),
  ].join("\n");

  writeFileSync(outputPath, csvContent, "utf-8");
  console.log(`CSV report exported to: ${outputPath}\n`);
}

function exportDetailedCsv(analyses: ConflictAnalysis[], outputPath: string) {
  const headers = [
    "Meeting Day Option",
    "Conflict Count",
    "Conflicting Lodge Name",
    "Conflicting Lodge City",
    "Distance (miles)",
    "Conflicting Lodge Meeting Time",
  ];

  const rows: string[][] = [];

  for (const analysis of analyses) {
    const dayOption = formatDayOption(analysis);

    if (analysis.conflictingLodges.length === 0) {
      rows.push([dayOption, "0", "No conflicts", "", "", ""]);
    } else {
      for (const conflict of analysis.conflictingLodges) {
        rows.push([
          dayOption,
          analysis.conflictCount.toString(),
          conflict.lodge.name,
          conflict.lodge.address.city,
          conflict.distance.toString(),
          conflict.lodge.meetings[0]?.notes || "",
        ]);
      }
    }
  }

  const csvContent = [
    headers.join(","),
    ...rows.map((row) => row.map(escapeCSV).join(",")),
  ].join("\n");

  writeFileSync(outputPath, csvContent, "utf-8");
  console.log(`Detailed CSV report exported to: ${outputPath}\n`);
}

function escapeCSV(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

// ============================================================================
// Batch Analysis for All Lodges
// ============================================================================

interface LodgeSummary {
  lodgeId: string;
  lodgeName: string;
  city: string;
  currentMeeting: string;
  bestOption: string;
  bestOptionConflicts: number;
  secondBestOption: string;
  secondBestOptionConflicts: number;
  thirdBestOption: string;
  thirdBestOptionConflicts: number;
  totalLodgesInRadius: number;
}

function runBatchAnalysis(lodges: Lodge[], config: Config): LodgeSummary[] {
  const summaries: LodgeSummary[] = [];
  let processedCount = 0;
  const totalLodges = lodges.length;

  console.log(`\nBATCH ANALYSIS: Processing ${totalLodges} lodges...\n`);

  for (const lodge of lodges) {
    processedCount++;

    // Progress indicator
    if (processedCount % 10 === 0 || processedCount === totalLodges) {
      process.stdout.write(
        `\rProgress: ${processedCount}/${totalLodges} (${((processedCount / totalLodges) * 100).toFixed(1)}%)`,
      );
    }

    // Skip lodges without meeting info
    const meeting = lodge.meetings[0];
    if (!meeting || !meeting.recurrence) {
      continue;
    }

    // Get lodges within radius (excluding this lodge)
    const lodgesInRadius = getLodgesWithinRadius(
      lodges,
      lodge.location,
      config.radiusMiles,
      lodge.id,
    );

    // Analyze all possible meeting days
    let analyses: ConflictAnalysis[] = [];
    const daysToAnalyze = config.excludeWeekends
      ? DAYS_OF_WEEK.filter((day) => day !== "Saturday" && day !== "Sunday")
      : DAYS_OF_WEEK;

    // Only analyze weeks 1-4 (monthly recurring options, exclude 5th/Last week)
    for (let week = 1; week <= 4; week++) {
      for (const day of daysToAnalyze) {
        const analysis = analyzeConflictsForDay(week, day, lodgesInRadius);
        analyses.push(analysis);
      }
    }

    // Sort by weighted conflict score (distance-weighted)
    analyses.sort((a, b) => {
      if (a.weightedConflictScore !== b.weightedConflictScore) {
        return a.weightedConflictScore - b.weightedConflictScore;
      }
      if (a.conflictCount !== b.conflictCount) {
        return a.conflictCount - b.conflictCount;
      }
      return b.nearestConflict - a.nearestConflict;
    });

    // Filter out booked dates for this lodge
    if (lodge.bookedDates && lodge.bookedDates.length > 0) {
      const weekNames = ["", "1st", "2nd", "3rd", "4th", "Last"];
      const bookedSet = new Set(lodge.bookedDates.map((d) => d.toLowerCase()));

      analyses = analyses.filter((analysis) => {
        const dayString =
          `${weekNames[analysis.weekOfMonth]} ${analysis.dayOfWeek}`.toLowerCase();
        return !bookedSet.has(dayString);
      });
    }

    const best = analyses[0];
    const secondBest = analyses[1];
    const thirdBest = analyses[2];

    summaries.push({
      lodgeId: lodge.id,
      lodgeName: lodge.name,
      city: lodge.address.city,
      currentMeeting: meeting.notes || "N/A",
      bestOption: formatDayOption(best),
      bestOptionConflicts: best.conflictCount,
      secondBestOption: formatDayOption(secondBest),
      secondBestOptionConflicts: secondBest.conflictCount,
      thirdBestOption: formatDayOption(thirdBest),
      thirdBestOptionConflicts: thirdBest.conflictCount,
      totalLodgesInRadius: lodgesInRadius.length,
    });
  }

  console.log(
    `\n\nBatch analysis complete! Processed ${summaries.length} lodges.\n`,
  );
  return summaries;
}

function exportBatchAnalysis(summaries: LodgeSummary[], outputPath: string) {
  const headers = [
    "Lodge ID",
    "Lodge Name",
    "City",
    "Current Meeting",
    "Best Option",
    "Best Conflicts",
    "2nd Best Option",
    "2nd Best Conflicts",
    "3rd Best Option",
    "3rd Best Conflicts",
    "Lodges in Radius",
  ];

  const rows = summaries.map((summary) => [
    summary.lodgeId,
    summary.lodgeName,
    summary.city,
    summary.currentMeeting,
    summary.bestOption,
    summary.bestOptionConflicts,
    summary.secondBestOption,
    summary.secondBestOptionConflicts,
    summary.thirdBestOption,
    summary.thirdBestOptionConflicts,
    summary.totalLodgesInRadius,
  ]);

  const csvContent = [
    headers.join(","),
    ...rows.map((row) => row.map((cell) => escapeCSV(String(cell))).join(",")),
  ].join("\n");

  writeFileSync(outputPath, csvContent, "utf-8");
  console.log(`Batch analysis report exported to: ${outputPath}\n`);
}

function printBatchSummary(summaries: LodgeSummary[]) {
  console.log("=".repeat(80));
  console.log("BATCH ANALYSIS SUMMARY");
  console.log("Grand Lodge of Michigan - Lodge Meeting Conflict Analysis");
  console.log("=".repeat(80));

  // Count perfect options
  const perfectOptions = summaries.filter((s) => s.bestOptionConflicts === 0);
  const highConflict = summaries.filter((s) => s.bestOptionConflicts > 20);

  console.log(`\nStatistics:\n`);
  console.log(`  Total Lodges Analyzed: ${summaries.length}`);
  console.log(
    `  Lodges with ZERO conflict options: ${perfectOptions.length} (${((perfectOptions.length / summaries.length) * 100).toFixed(1)}%)`,
  );
  console.log(
    `  Lodges with high conflict (>20): ${highConflict.length} (${((highConflict.length / summaries.length) * 100).toFixed(1)}%)`,
  );

  // Average conflicts
  const avgConflicts =
    summaries.reduce((sum, s) => sum + s.bestOptionConflicts, 0) /
    summaries.length;
  console.log(`  Average conflicts in best option: ${avgConflicts.toFixed(1)}`);

  // Most popular best options
  const bestOptionsCount: { [key: string]: number } = {};
  summaries.forEach((s) => {
    bestOptionsCount[s.bestOption] = (bestOptionsCount[s.bestOption] || 0) + 1;
  });

  const topBestOptions = Object.entries(bestOptionsCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  console.log(`\nMost Common Best Meeting Days:\n`);
  topBestOptions.forEach(([day, count], idx) => {
    console.log(
      `  ${idx + 1}. ${day.padEnd(20)} - ${count} lodges (${((count / summaries.length) * 100).toFixed(1)}%)`,
    );
  });

  // Show some examples with zero conflicts
  if (perfectOptions.length > 0) {
    console.log(`\nSample Lodges with ZERO Conflict Options:\n`);
    perfectOptions.slice(0, 5).forEach((lodge) => {
      console.log(`  - ${lodge.lodgeName} (${lodge.city})`);
      console.log(`    Current: ${lodge.currentMeeting}`);
      console.log(`    Best: ${lodge.bestOption} (0 conflicts)\n`);
    });
  }

  // Show some with high conflicts
  if (highConflict.length > 0) {
    console.log(`\nSample Lodges with High Conflicts:\n`);
    highConflict.slice(0, 5).forEach((lodge) => {
      console.log(`  - ${lodge.lodgeName} (${lodge.city})`);
      console.log(`    Current: ${lodge.currentMeeting}`);
      console.log(
        `    Best available: ${lodge.bestOption} (${lodge.bestOptionConflicts} conflicts)\n`,
      );
    });
  }

  console.log("=".repeat(80) + "\n");
}

// ============================================================================
// Main CLI
// ============================================================================

async function main() {
  const args = process.argv.slice(2);

  // Default config
  const config: Config = {
    targetLodgeName: "",
    radiusMiles: 10000, // Effectively unlimited (covers all of Michigan and beyond)
    outputCsv: true,
    outputConsole: true,
    outputHtml: true,
    showVisualizations: true,
    analyzeAllLodges: false,
    excludeWeekends: true,
  };

  // Parse command line arguments
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--lodge" && args[i + 1]) {
      config.targetLodgeName = args[i + 1];
      i++;
    } else if (args[i] === "--radius" && args[i + 1]) {
      config.radiusMiles = parseInt(args[i + 1]);
      i++;
    } else if (args[i] === "--no-csv") {
      config.outputCsv = false;
    } else if (args[i] === "--no-console") {
      config.outputConsole = false;
    } else if (args[i] === "--no-html") {
      config.outputHtml = false;
    } else if (args[i] === "--no-viz") {
      config.showVisualizations = false;
    } else if (args[i] === "--all-lodges") {
      config.analyzeAllLodges = true;
    } else if (args[i] === "--weekends") {
      config.excludeWeekends = false;
    } else if (args[i] === "--no-weekends") {
      config.excludeWeekends = true;
    } else if (args[i] === "--help") {
      console.log(`
Usage: tsx analyzeMeetings.ts [options]

Options:
  --lodge <name>    Target lodge name to analyze (required for single lodge analysis)
  --radius <miles>  Search radius in miles (default: all lodges)
  --all-lodges      Analyze ALL lodges and generate batch report
  --weekends        Include Saturday and Sunday in analysis (excluded by default)
  --no-csv          Skip CSV export
  --no-console      Skip console output
  --no-html         Skip HTML report generation
  --no-viz          Skip console visualizations
  --help            Show this help message

Examples:
  tsx analyzeMeetings.ts --lodge "Your Lodge Name" --radius 150
  tsx analyzeMeetings.ts --lodge "Your Lodge Name" --radius 100
  tsx analyzeMeetings.ts --all-lodges  # Analyze every lodge
  tsx analyzeMeetings.ts --all-lodges --no-weekends  # Weekdays only
      `);
      return;
    }
  }

  // Load lodge data from root directory
  const dataPath = resolve(__dirname, "lodges-final.json");
  const lodges: Lodge[] = JSON.parse(readFileSync(dataPath, "utf-8"));

  // Check if batch analysis mode
  if (config.analyzeAllLodges) {
    const summaries = runBatchAnalysis(lodges, config);

    if (config.outputConsole) {
      printBatchSummary(summaries);
    }

    if (config.outputCsv) {
      const batchPath = resolve(__dirname, "all-lodges-analysis.csv");
      exportBatchAnalysis(summaries, batchPath);
    }

    return; // Exit after batch analysis
  }

  // Single lodge analysis (original behavior)
  // Check if lodge name was provided
  if (!config.targetLodgeName) {
    console.error(
      '\nError: Please specify a lodge name using --lodge "Lodge Name"',
    );
    console.error("Or use --all-lodges to analyze all lodges.\n");
    return;
  }

  // Filter days if excluding weekends
  const daysToAnalyze = config.excludeWeekends
    ? DAYS_OF_WEEK.filter((day) => day !== "Saturday" && day !== "Sunday")
    : DAYS_OF_WEEK;

  // Run analysis
  const analyses = runFullAnalysis(lodges, config);

  // Get lodge count for percentage calculations
  const target = findTargetLodge(lodges, config.targetLodgeName);
  if (!target) {
    throw new Error(`Lodge "${config.targetLodgeName}" not found`);
  }
  const lodgesInRadius = getLodgesWithinRadius(
    lodges,
    target.location,
    config.radiusMiles,
    target.id,
  );

  // Output results
  if (config.outputConsole) {
    printConsoleReport(analyses, lodgesInRadius.length);

    if (config.showVisualizations) {
      printVisualizationsToConsole(analyses, lodgesInRadius.length);
    }
  }

  if (config.outputCsv) {
    const summaryPath = resolve(__dirname, "meeting-analysis-summary.csv");
    const detailedPath = resolve(__dirname, "meeting-analysis-detailed.csv");

    exportToCsv(analyses, summaryPath);
    exportDetailedCsv(analyses, detailedPath);
  }

  if (config.outputHtml) {
    const htmlPath = resolve(__dirname, "meeting-analysis-report.html");
    const htmlContent = generateHtmlReport(
      analyses,
      target,
      config,
      lodgesInRadius,
    );
    writeFileSync(htmlPath, htmlContent, "utf-8");
    console.log(`Interactive HTML report exported to: ${htmlPath}\n`);
  }
}

// Run the script
main().catch((error) => {
  console.error("❌ Error:", error.message);
  process.exit(1);
});
