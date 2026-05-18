import {
  canParse,
  analyzeMissingData,
  printStats,
  MissingDataStats,
} from "./checkMissing";
import * as fs from "fs";

// Mock fs module
jest.mock("fs");
const mockedFs = fs as jest.Mocked<typeof fs>;

describe("checkMissing", () => {
  describe("canParse", () => {
    it("should return false for null or empty strings", () => {
      expect(canParse(null)).toBe(false);
      expect(canParse("")).toBe(false);
      expect(canParse("   ")).toBe(false);
    });

    it("should return true for valid meeting times", () => {
      expect(canParse("1st Monday @ 7:00 PM")).toBe(true);
      expect(canParse("2nd Tuesday @ 7:30 PM")).toBe(true);
      expect(canParse("3rd Wednesday @ 8:00 PM")).toBe(true);
      expect(canParse("4th Thursday @ 6:30 PM")).toBe(true);
      expect(canParse("5th Friday @ 7:00 PM")).toBe(true);
      expect(canParse("Last Saturday @ 7:00 PM")).toBe(true);
    });

    it("should return true for all days of week", () => {
      expect(canParse("1st Monday")).toBe(true);
      expect(canParse("2nd Tuesday")).toBe(true);
      expect(canParse("3rd Wednesday")).toBe(true);
      expect(canParse("4th Thursday")).toBe(true);
      expect(canParse("1st Friday")).toBe(true);
      expect(canParse("2nd Saturday")).toBe(true);
      expect(canParse("3rd Sunday")).toBe(true);
    });

    it("should return true regardless of case", () => {
      expect(canParse("1ST MONDAY")).toBe(true);
      expect(canParse("2ND tuesday")).toBe(true);
      expect(canParse("3RD WeDnEsDaY")).toBe(true);
    });

    it("should return true for meeting times with exception months", () => {
      expect(canParse("2nd Wednesday @ 7:30 PM, except July and August")).toBe(
        true,
      );
      expect(
        canParse("1st Monday @ 7:00 PM, Every month except December"),
      ).toBe(true);
    });

    it("should return false for missing week indicator", () => {
      expect(canParse("Monday @ 7:00 PM")).toBe(false);
      expect(canParse("Tuesday at 7pm")).toBe(false);
    });

    it("should return false for missing day of week", () => {
      expect(canParse("1st of the month @ 7:00 PM")).toBe(false);
      expect(canParse("2nd @ 7:30 PM")).toBe(false);
    });

    it("should return false for invalid format", () => {
      expect(canParse("Every other week")).toBe(false);
      expect(canParse("TBD")).toBe(false);
      expect(canParse("Call for details")).toBe(false);
    });
  });

  describe("analyzeMissingData", () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });

    it("should analyze data with no issues", () => {
      const mockData = [
        {
          lodges: [
            { name: "Lodge 1", meetingTimes: "1st Monday @ 7:00 PM" },
            { name: "Lodge 2", meetingTimes: "2nd Tuesday @ 7:30 PM" },
          ],
        },
      ];

      mockedFs.readFileSync.mockReturnValue(JSON.stringify(mockData));

      const result = analyzeMissingData("test.json");

      expect(result.totalLodges).toBe(2);
      expect(result.missingMeetingTimes).toBe(0);
      expect(result.emptyMeetingTimes).toBe(0);
      expect(result.unparseable).toBe(0);
      expect(result.examples).toHaveLength(0);
    });

    it("should detect missing meeting times", () => {
      const mockData = [
        {
          lodges: [
            { name: "Lodge 1", meetingTimes: null },
            { name: "Lodge 2", meetingTimes: "1st Monday" },
          ],
        },
      ];

      mockedFs.readFileSync.mockReturnValue(JSON.stringify(mockData));

      const result = analyzeMissingData("test.json");

      expect(result.totalLodges).toBe(2);
      expect(result.missingMeetingTimes).toBe(1);
      expect(result.examples).toContainEqual({
        name: "Lodge 1",
        reason: "NULL",
        value: null,
      });
    });

    it("should detect empty meeting times", () => {
      const mockData = [
        {
          lodges: [
            { name: "Lodge 1", meetingTimes: "" },
            { name: "Lodge 2", meetingTimes: "1st Monday" },
          ],
        },
      ];

      mockedFs.readFileSync.mockReturnValue(JSON.stringify(mockData));

      const result = analyzeMissingData("test.json");

      expect(result.totalLodges).toBe(2);
      expect(result.emptyMeetingTimes).toBe(1);
      expect(result.examples).toHaveLength(1);
    });

    it("should detect unparseable meeting times", () => {
      const mockData = [
        {
          lodges: [
            { name: "Lodge 1", meetingTimes: "Call for times" },
            { name: "Lodge 2", meetingTimes: "Tuesday @ 7:00 PM" }, // Missing week
          ],
        },
      ];

      mockedFs.readFileSync.mockReturnValue(JSON.stringify(mockData));

      const result = analyzeMissingData("test.json");

      expect(result.totalLodges).toBe(2);
      expect(result.unparseable).toBe(2);
      expect(result.examples).toHaveLength(2);
    });

    it("should limit examples to 20", () => {
      const lodges = Array.from({ length: 30 }, (_, i) => ({
        name: `Lodge ${i}`,
        meetingTimes: "Invalid",
      }));

      const mockData = [{ lodges }];

      mockedFs.readFileSync.mockReturnValue(JSON.stringify(mockData));

      const result = analyzeMissingData("test.json");

      expect(result.unparseable).toBe(30);
      expect(result.examples.length).toBeLessThanOrEqual(20);
    });

    it("should handle multiple locations", () => {
      const mockData = [
        {
          lodges: [{ name: "Lodge 1", meetingTimes: "1st Monday" }],
        },
        {
          lodges: [
            { name: "Lodge 2", meetingTimes: "2nd Tuesday" },
            { name: "Lodge 3", meetingTimes: null },
          ],
        },
      ];

      mockedFs.readFileSync.mockReturnValue(JSON.stringify(mockData));

      const result = analyzeMissingData("test.json");

      expect(result.totalLodges).toBe(3);
      expect(result.missingMeetingTimes).toBe(1);
    });

    it("should use default file path when not provided", () => {
      const mockData = [
        { lodges: [{ name: "Test", meetingTimes: "1st Monday" }] },
      ];
      mockedFs.readFileSync.mockReturnValue(JSON.stringify(mockData));

      analyzeMissingData();

      expect(mockedFs.readFileSync).toHaveBeenCalledWith(
        "lodges-parsed.json",
        "utf-8",
      );
    });
  });

  describe("printStats", () => {
    let consoleLogSpy: jest.SpyInstance;

    beforeEach(() => {
      consoleLogSpy = jest.spyOn(console, "log").mockImplementation();
    });

    afterEach(() => {
      consoleLogSpy.mockRestore();
    });

    it("should print statistics correctly", () => {
      const stats: MissingDataStats = {
        totalLodges: 100,
        missingMeetingTimes: 2,
        emptyMeetingTimes: 1,
        unparseable: 3,
        examples: [
          { name: "Lodge 1", reason: "NULL", value: null },
          { name: "Lodge 2", reason: "UNPARSEABLE", value: "Invalid" },
        ],
      };

      printStats(stats);

      expect(consoleLogSpy).toHaveBeenCalledWith("Total Lodges:", 100);
      expect(consoleLogSpy).toHaveBeenCalledWith(
        "Missing meetingTimes field:",
        2,
      );
      expect(consoleLogSpy).toHaveBeenCalledWith(
        "Empty meetingTimes field:",
        1,
      );
      expect(consoleLogSpy).toHaveBeenCalledWith(
        "Unparseable meetingTimes:",
        3,
      );
      expect(consoleLogSpy).toHaveBeenCalledWith(
        "Total without valid meeting info:",
        6,
      );
      expect(consoleLogSpy).toHaveBeenCalledWith("Percentage:", "6.00%");
    });

    it("should print first 20 examples", () => {
      const examples = Array.from({ length: 25 }, (_, i) => ({
        name: `Lodge ${i}`,
        reason: "NULL",
        value: null,
      }));

      const stats: MissingDataStats = {
        totalLodges: 100,
        missingMeetingTimes: 25,
        emptyMeetingTimes: 0,
        unparseable: 0,
        examples,
      };

      printStats(stats);

      // Should only print 20 examples
      const exampleCalls = consoleLogSpy.mock.calls.filter((call) =>
        call[0].includes("[NULL]"),
      );
      expect(exampleCalls).toHaveLength(20);
    });

    it("should handle zero lodges without division errors", () => {
      const stats: MissingDataStats = {
        totalLodges: 0,
        missingMeetingTimes: 0,
        emptyMeetingTimes: 0,
        unparseable: 0,
        examples: [],
      };

      expect(() => printStats(stats)).not.toThrow();
      expect(consoleLogSpy).toHaveBeenCalledWith("Percentage:", "NaN%");
    });
  });
});
