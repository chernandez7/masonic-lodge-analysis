import { decodeHTML, stripHTML, parseLodgeHTML } from "./parseLodges";

// Mock the lodges.js module before importing
jest.mock(
  "./lodges.js",
  () => ({
    LODGES: [],
  }),
  { virtual: true },
);

describe("parseLodges", () => {
  describe("decodeHTML", () => {
    it("should decode HTML entities", () => {
      expect(decodeHTML("&lt;div&gt;")).toBe("<div>");
      expect(decodeHTML("&amp;")).toBe("&");
      expect(decodeHTML("&quot;text&quot;")).toBe('"text"');
      expect(decodeHTML("&#39;text&#39;")).toBe("'text'");
      expect(decodeHTML("&#x27;test&#x27;")).toBe("'test'");
    });

    it("should decode unicode escape sequences", () => {
      expect(decodeHTML("\\u003Cdiv\\u003E")).toBe("<div>");
      expect(decodeHTML("\\u0026")).toBe("&");
    });

    it("should handle mixed entities", () => {
      expect(decodeHTML("&lt;p&gt;Hello &amp; \\u0026 World&lt;/p&gt;")).toBe(
        "<p>Hello & & World</p>",
      );
    });

    it("should return unchanged text when no entities", () => {
      expect(decodeHTML("plain text")).toBe("plain text");
    });

    it("should leave unknown entities unchanged", () => {
      expect(decodeHTML("&unknown;")).toBe("&unknown;");
      expect(decodeHTML("&#9999;")).toBe("&#9999;");
    });

    it("should handle empty string", () => {
      expect(decodeHTML("")).toBe("");
    });
  });

  describe("stripHTML", () => {
    it("should remove HTML tags", () => {
      expect(stripHTML("<div>Hello</div>")).toBe("Hello");
      expect(stripHTML("<p>Test <span>content</span></p>")).toBe(
        "Test content",
      );
    });

    it("should convert br tags to newlines", () => {
      expect(stripHTML("Line 1<br>Line 2")).toBe("Line 1 Line 2");
      expect(stripHTML("Line 1<br/>Line 2")).toBe("Line 1 Line 2");
      expect(stripHTML("Line 1<br />Line 2")).toBe("Line 1 Line 2");
    });

    it("should normalize whitespace", () => {
      expect(stripHTML("  multiple   spaces  ")).toBe("multiple spaces");
      expect(stripHTML("tab\t\ttab")).toBe("tab tab");
    });

    it("should handle empty string", () => {
      expect(stripHTML("")).toBe("");
    });

    it("should handle text without HTML", () => {
      expect(stripHTML("plain text")).toBe("plain text");
    });
  });

  describe("parseLodgeHTML", () => {
    it("should parse single lodge HTML", () => {
      const html = `<div><h4><a href='/public_lodges/lodge/139'>Grand Haven Lodge 139</a></h4><p>Phone Number: (616) 555-1234<br>Meeting Times: 2nd Wednesday @ 7:30 PM, Every month</div>`;
      const result = parseLodgeHTML(html);

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        lodgeId: 139,
        name: "Grand Haven Lodge 139",
        phone: "(616) 555-1234",
        meetingTimes: "2nd Wednesday @ 7:30 PM, Every month",
      });
    });

    it("should parse lodge with missing phone number", () => {
      const html = `<a href='/public_lodges/lodge/100'>Test Lodge 100</a><p>Phone Number: <br>Meeting Times: 1st Monday @ 7:00 PM</p>`;
      const result = parseLodgeHTML(html);

      expect(result).toHaveLength(1);
      expect(result[0].phone).toBeNull();
      expect(result[0].name).toBe("Test Lodge 100");
    });

    it("should parse multiple lodges separated by hr", () => {
      const html = `
        <a href='/public_lodges/lodge/1'>Lodge 1</a><p>Phone Number: 111<br>Meeting Times: 1st Monday</p>
        <hr>
        <a href='/public_lodges/lodge/2'>Lodge 2</a><p>Phone Number: 222<br>Meeting Times: 2nd Tuesday</p>
      `;
      const result = parseLodgeHTML(html);

      expect(result).toHaveLength(2);
      expect(result[0].lodgeId).toBe(1);
      expect(result[1].lodgeId).toBe(2);
    });

    it("should handle lodge without meeting times", () => {
      const html = `<a href='/public_lodges/lodge/50'>Test Lodge 50</a><p>Phone Number: 555</p>`;
      const result = parseLodgeHTML(html);

      expect(result).toHaveLength(1);
      expect(result[0].meetingTimes).toBeUndefined();
    });

    it("should handle empty HTML", () => {
      const result = parseLodgeHTML("");
      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({});
    });

    it("should handle malformed HTML gracefully", () => {
      const html = `<div>Random content without lodge data</div>`;
      const result = parseLodgeHTML(html);

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({});
    });

    it("should parse lodge with HTML entities in name", () => {
      const html = `<a href='/public_lodges/lodge/5'>Lodge &amp; Chapter 5</a><p>Phone Number: <br>Meeting Times: 3rd Thursday</p>`;
      const result = parseLodgeHTML(html);

      expect(result[0].name).toBe("Lodge & Chapter 5");
    });

    it("should trim whitespace from extracted values", () => {
      const html = `<a href='/public_lodges/lodge/10'>  Test Lodge 10  </a><p>Phone Number:   (555) 123-4567   <br>Meeting Times:   1st Monday @ 7:00 PM   </p>`;
      const result = parseLodgeHTML(html);

      expect(result[0].name).toBe("Test Lodge 10");
      expect(result[0].phone).toBe("(555) 123-4567");
      expect(result[0].meetingTimes).toBe("1st Monday @ 7:00 PM");
    });
  });
});
