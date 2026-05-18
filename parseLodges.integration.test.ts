import { parseLodges, getStats, generateCSV } from "./parseLodges";

// Mock the lodges.js module before importing
jest.mock(
  "./lodges.js",
  () => ({
    LODGES: [
      {
        id: 1,
        lat: 42.7789,
        lng: -86.2289,
        address: "123 Main St",
        address2: "",
        city: "Grand Haven",
        state: "MI",
        zip: "49417",
        lodges: `<a href='/public_lodges/lodge/139'>Grand Haven Lodge 139</a><p>Phone Number: (616) 555-1234<br>Meeting Times: 2nd Wednesday @ 7:30 PM, Every month</p>`,
      },
      {
        id: 2,
        lat: 43.0,
        lng: -86.0,
        address: "456 Oak Ave",
        address2: "Suite 100",
        city: "Holland",
        state: "MI",
        zip: "49423",
        lodges: `<a href='/public_lodges/lodge/100'>Test Lodge 100</a><p>Phone Number: <br>Meeting Times: 1st Monday @ 7:00 PM</p><hr><a href='/public_lodges/lodge/101'>Test Lodge 101</a><p>Phone Number: (616) 555-5678<br>Meeting Times: 3rd Thursday</p>`,
      },
    ],
  }),
  { virtual: true },
);

describe("parseLodges integration", () => {
  describe("parseLodges", () => {
    it("should parse all lodges from raw data", () => {
      const result = parseLodges();

      expect(result).toHaveLength(2);
      expect(result[0].locationId).toBe(1);
      expect(result[0].coordinates).toEqual({ lat: 42.7789, lng: -86.2289 });
      expect(result[0].address).toEqual({
        street: "123 Main St",
        street2: "",
        city: "Grand Haven",
        state: "MI",
        zip: "49417",
      });
      expect(result[0].lodges).toHaveLength(1);
      expect(result[0].lodges[0].name).toBe("Grand Haven Lodge 139");
    });

    it("should handle multiple lodges at same location", () => {
      const result = parseLodges();

      expect(result[1].lodges).toHaveLength(2);
      expect(result[1].lodges[0].lodgeId).toBe(100);
      expect(result[1].lodges[1].lodgeId).toBe(101);
    });
  });

  describe("getStats", () => {
    it("should calculate statistics correctly", () => {
      const parsedData = parseLodges();
      const stats = getStats(parsedData);

      expect(stats.totalLocations).toBe(2);
      expect(stats.totalLodges).toBe(3);
      expect(stats.lodgesWithPhone).toBe(2);
      expect(stats.citiesWithMostLodges).toBeDefined();
      expect(Array.isArray(stats.citiesWithMostLodges)).toBe(true);
    });

    it("should rank cities by lodge count", () => {
      const parsedData = parseLodges();
      const stats = getStats(parsedData);

      expect(stats.citiesWithMostLodges[0].city).toBe("Holland");
      expect(stats.citiesWithMostLodges[0].count).toBe(2);
      expect(stats.citiesWithMostLodges[1].city).toBe("Grand Haven");
      expect(stats.citiesWithMostLodges[1].count).toBe(1);
    });

    it("should handle empty data", () => {
      const stats = getStats([]);

      expect(stats.totalLocations).toBe(0);
      expect(stats.totalLodges).toBe(0);
      expect(stats.lodgesWithPhone).toBe(0);
      expect(stats.citiesWithMostLodges).toEqual([]);
    });
  });

  describe("generateCSV", () => {
    it("should generate CSV with proper headers", () => {
      const parsedData = parseLodges();
      const csv = generateCSV(parsedData);

      expect(csv).toContain("Location ID,Latitude,Longitude");
      expect(csv).toContain("Lodge ID,Lodge Name,Phone,Meeting Times");
    });

    it("should generate CSV rows for all lodges", () => {
      const parsedData = parseLodges();
      const csv = generateCSV(parsedData);
      const lines = csv.split("\n");

      // Header + 3 lodges = 4 lines
      expect(lines).toHaveLength(4);
    });

    it("should escape quotes in CSV fields", () => {
      const testData = [
        {
          locationId: 1,
          coordinates: { lat: 42.0, lng: -86.0 },
          address: {
            street: 'Street with "quotes"',
            street2: "",
            city: "City",
            state: "MI",
            zip: "12345",
          },
          lodges: [
            {
              lodgeId: 1,
              name: 'Lodge "Test"',
              phone: "555-1234",
              meetingTimes: "1st Monday",
            },
          ],
        },
      ];

      const csv = generateCSV(testData);

      expect(csv).toContain('""quotes""');
      expect(csv).toContain('Lodge ""Test""');
    });

    it("should handle missing values", () => {
      const testData = [
        {
          locationId: 1,
          coordinates: { lat: 42.0, lng: -86.0 },
          address: {
            street: "Street",
            street2: "",
            city: "City",
            state: "MI",
            zip: "12345",
          },
          lodges: [
            {
              lodgeId: undefined,
              name: undefined,
              phone: null,
              meetingTimes: undefined,
            },
          ],
        },
      ];

      const csv = generateCSV(testData);
      const lines = csv.split("\n");

      expect(lines).toHaveLength(2); // header + 1 lodge
      expect(lines[1]).toContain('""'); // empty fields
    });

    it("should handle empty data", () => {
      const csv = generateCSV([]);
      const lines = csv.split("\n");

      expect(lines).toHaveLength(1); // just header
    });
  });
});
