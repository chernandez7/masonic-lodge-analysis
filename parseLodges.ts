import { writeFileSync } from "fs";
// import { LODGES } from "./lodges.js";  // NOTE: Old format - now using lodges-final.json

// Type definitions
interface RawLodgeLocation {
  id: number;
  lat: number;
  lng: number;
  address: string;
  address2: string;
  city: string;
  state: string;
  zip: string;
  lodges: string;
}

interface Lodge {
  lodgeId?: number;
  name?: string;
  phone?: string | null;
  meetingTimes?: string;
}

interface ParsedLocation {
  locationId: number;
  coordinates: {
    lat: number;
    lng: number;
  };
  address: {
    street: string;
    street2: string;
    city: string;
    state: string;
    zip: string;
  };
  lodges: Lodge[];
}

interface Stats {
  totalLocations: number;
  totalLodges: number;
  lodgesWithPhone: number;
  citiesWithMostLodges: Array<{ city: string; count: number }>;
}

const lodgesData: RawLodgeLocation[] = []; // LODGES; // NOTE: Old format - now using lodges-final.json

// Helper function to decode HTML entities
export function decodeHTML(html: string): string {
  const entities: Record<string, string> = {
    "&lt;": "<",
    "&gt;": ">",
    "&amp;": "&",
    "&quot;": '"',
    "&#x27;": "'",
    "&#39;": "'",
    "\\u003C": "<",
    "\\u003E": ">",
    "\\u0026": "&",
  };

  return html.replace(
    /&[#\w]+;|\\u[\dA-F]{4}/gi,
    (match) => entities[match] || match,
  );
}

// Helper function to extract text from HTML
export function stripHTML(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Helper function to parse individual lodge info from HTML
export function parseLodgeHTML(html: string): Lodge[] {
  const decoded = decodeHTML(html);

  // Split by <hr> to handle multiple lodges at same location
  const lodgeSections = decoded.split("<hr>");

  return lodgeSections.map((section): Lodge => {
    const lodge: Lodge = {};

    // Extract lodge name and ID from link
    const nameMatch = section.match(
      /<a href=['"]\/public_lodges\/lodge\/(\d+)['"]>([^<]+)<\/a>/,
    );
    if (nameMatch) {
      lodge.lodgeId = parseInt(nameMatch[1]);
      lodge.name = nameMatch[2].trim();
    }

    // Extract phone number
    const phoneMatch = section.match(/Phone Number:\s*([^\n<]+)/);
    if (phoneMatch) {
      lodge.phone = phoneMatch[1].trim() || null;
    }

    // Extract meeting times
    const meetingMatch = section.match(/Meeting Times:\s*([^\n<]+)/);
    if (meetingMatch) {
      lodge.meetingTimes = meetingMatch[1].trim();
    }

    return lodge;
  });
}

// Main parsing function
export function parseLodges(): ParsedLocation[] {
  const parsed = lodgesData.map((location): ParsedLocation => {
    const lodges = parseLodgeHTML(location.lodges);

    return {
      locationId: location.id,
      coordinates: {
        lat: location.lat,
        lng: location.lng,
      },
      address: {
        street: location.address,
        street2: location.address2,
        city: location.city,
        state: location.state,
        zip: location.zip,
      },
      lodges: lodges,
    };
  });

  return parsed;
}

// Statistics function
export function getStats(parsedData: ParsedLocation[]): Stats {
  const totalLocations = parsedData.length;
  const totalLodges = parsedData.reduce(
    (sum, loc) => sum + loc.lodges.length,
    0,
  );
  const lodgesWithPhone = parsedData.reduce(
    (sum, loc) =>
      sum + loc.lodges.filter((l) => l.phone && l.phone !== "").length,
    0,
  );

  // Count by city
  const cityCounts: Record<string, number> = {};
  parsedData.forEach((loc) => {
    const city = loc.address.city;
    cityCounts[city] = (cityCounts[city] || 0) + loc.lodges.length;
  });

  return {
    totalLocations,
    totalLodges,
    lodgesWithPhone,
    citiesWithMostLodges: Object.entries(cityCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([city, count]) => ({ city, count })),
  };
}

export function generateCSV(parsedData: ParsedLocation[]): string {
  const rows: string[] = [];
  // CSV header
  rows.push(
    "Location ID,Latitude,Longitude,Street,Street2,City,State,ZIP,Lodge ID,Lodge Name,Phone,Meeting Times",
  );

  // CSV rows - one row per lodge
  for (const location of parsedData) {
    for (const lodge of location.lodges) {
      const row = [
        location.locationId,
        location.coordinates.lat,
        location.coordinates.lng,
        `"${location.address.street.replace(/"/g, '""')}"`,
        `"${location.address.street2.replace(/"/g, '""')}"`,
        `"${location.address.city.replace(/"/g, '""')}"`,
        location.address.state,
        location.address.zip,
        lodge.lodgeId || "",
        `"${(lodge.name || "").replace(/"/g, '""')}"`,
        `"${(lodge.phone || "").replace(/"/g, '""')}"`,
        `"${(lodge.meetingTimes || "").replace(/"/g, '""')}"`,
      ];
      rows.push(row.join(","));
    }
  }

  return rows.join("\n");
}

// Main execution
export function main(): void {
  console.log("Parsing lodges data...\n");

  const parsedData = parseLodges();
  const stats = getStats(parsedData);

  // Display statistics
  console.log("=== Statistics ===");
  console.log(`Total Locations: ${stats.totalLocations}`);
  console.log(`Total Lodges: ${stats.totalLodges}`);
  console.log(`Lodges with Phone: ${stats.lodgesWithPhone}`);
  console.log("\nTop 10 Cities by Lodge Count:");
  stats.citiesWithMostLodges.forEach(({ city, count }, idx) => {
    console.log(`  ${idx + 1}. ${city}: ${count} lodge(s)`);
  });

  // Save parsed data to JSON
  writeFileSync("lodges-parsed.json", JSON.stringify(parsedData, null, 2));
  console.log(`\n✓ JSON saved to: lodges-parsed.json`);

  // Save parsed data to CSV
  const csv = generateCSV(parsedData);
  writeFileSync("lodges-parsed.csv", csv);
  console.log(`✓ CSV saved to: lodges-parsed.csv`);

  // Example: Display first location
  console.log("\n=== Example Location ===");
  console.log(JSON.stringify(parsedData[0], null, 2));
}

// Run if called directly (not during tests)
/* istanbul ignore next */
if (process.env.NODE_ENV !== "test" && typeof jest === "undefined") {
  main();
}
