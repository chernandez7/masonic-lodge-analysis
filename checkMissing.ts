import fs from "fs";

interface Lodge {
  name: string;
  meetingTimes: string | null;
}

interface LocationData {
  lodges: Lodge[];
}

interface Example {
  name: string;
  reason: string;
  value: string | null;
}

export interface MissingDataStats {
  totalLodges: number;
  missingMeetingTimes: number;
  emptyMeetingTimes: number;
  unparseable: number;
  examples: Example[];
}

// Simple parser test to match the TypeScript one
export function canParse(meetingTimeStr: string | null): boolean {
  if (!meetingTimeStr || meetingTimeStr.trim() === "") return false;

  const weekMatch = meetingTimeStr.match(/\b(1st|2nd|3rd|4th|5th|last)\b/i);
  const days = [
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
    "sunday",
  ];
  const lowerStr = meetingTimeStr.toLowerCase();
  const hasDay = days.some((day) => lowerStr.includes(day));

  return !!(weekMatch && hasDay);
}

export function analyzeMissingData(
  dataPath: string = "lodges-parsed.json",
): MissingDataStats {
  const data: LocationData[] = JSON.parse(fs.readFileSync(dataPath, "utf-8"));

  let totalLodges = 0;
  let missingMeetingTimes = 0;
  let emptyMeetingTimes = 0;
  let unparseable = 0;
  const examples: Example[] = [];

  data.forEach((location) => {
    location.lodges.forEach((lodge) => {
      totalLodges++;

      if (lodge.meetingTimes === null || lodge.meetingTimes === undefined) {
        missingMeetingTimes++;
        examples.push({
          name: lodge.name,
          reason: "NULL",
          value: lodge.meetingTimes,
        });
      } else if (lodge.meetingTimes.trim() === "") {
        emptyMeetingTimes++;
        examples.push({
          name: lodge.name,
          reason: "EMPTY",
          value: lodge.meetingTimes,
        });
      } else if (!canParse(lodge.meetingTimes)) {
        unparseable++;
        if (examples.length < 20) {
          examples.push({
            name: lodge.name,
            reason: "UNPARSEABLE",
            value: lodge.meetingTimes,
          });
        }
      }
    });
  });

  return {
    totalLodges,
    missingMeetingTimes,
    emptyMeetingTimes,
    unparseable,
    examples,
  };
}

export function printStats(stats: MissingDataStats): void {
  console.log("Total Lodges:", stats.totalLodges);
  console.log("Missing meetingTimes field:", stats.missingMeetingTimes);
  console.log("Empty meetingTimes field:", stats.emptyMeetingTimes);
  console.log("Unparseable meetingTimes:", stats.unparseable);
  console.log(
    "Total without valid meeting info:",
    stats.missingMeetingTimes + stats.emptyMeetingTimes + stats.unparseable,
  );
  console.log(
    "Percentage:",
    (
      ((stats.missingMeetingTimes +
        stats.emptyMeetingTimes +
        stats.unparseable) /
        stats.totalLodges) *
      100
    ).toFixed(2) + "%",
  );
  console.log("\nFirst 20 examples:");
  stats.examples.slice(0, 20).forEach((ex, i) => {
    console.log(`${i + 1}. [${ex.reason}] ${ex.name}: "${ex.value}"`);
  });
}

// Only run if executed directly (not during tests)
/* istanbul ignore next */
if (process.env.NODE_ENV !== "test" && typeof jest === "undefined") {
  const stats = analyzeMissingData();
  printStats(stats);
}
