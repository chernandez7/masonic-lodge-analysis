import { main } from "./parseLodges";
import * as fs from "fs";

// Mock lodges.js module
jest.mock(
  "./lodges.js",
  () => ({
    LODGES: [
      {
        id: 1,
        lat: 42.0,
        lng: -86.0,
        address: "Test St",
        address2: "",
        city: "TestCity",
        state: "MI",
        zip: "12345",
        lodges: `<a href='/public_lodges/lodge/1'>Test Lodge 1</a><p>Phone Number: 555-1234<br>Meeting Times: 1st Monday</p>`,
      },
    ],
  }),
  { virtual: true },
);

// Mock fs module
jest.mock("fs");
const mockedFs = fs as jest.Mocked<typeof fs>;

// Mock console.log to avoid cluttering test output
const originalLog = console.log;

describe("parseLodges main function", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    console.log = jest.fn();
  });

  afterEach(() => {
    console.log = originalLog;
  });

  it("should parse, save files, and display statistics", () => {
    main();

    // Verify JSON file was written
    expect(mockedFs.writeFileSync).toHaveBeenCalledWith(
      "lodges-parsed.json",
      expect.stringContaining("["),
    );

    // Verify CSV file was written
    expect(mockedFs.writeFileSync).toHaveBeenCalledWith(
      "lodges-parsed.csv",
      expect.stringContaining("Location ID"),
    );

    // Verify console output
    expect(console.log).toHaveBeenCalledWith("Parsing lodges data...\n");
    expect(console.log).toHaveBeenCalledWith("=== Statistics ===");
  });
});
