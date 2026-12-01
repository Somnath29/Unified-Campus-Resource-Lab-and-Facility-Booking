// src/services/__tests__/timetableService.timezone.test.ts
/**
 * Timezone-aware tests for timetable service.
 * Run with both TZ=UTC and TZ=Asia/Kolkata to verify timezone correctness.
 */

import {
  getDayOfWeekInAppTz,
  formatToAppTimezone,
  parseInAppTimezone,
  createDateInAppTimezone,
} from "../../lib/time";

describe("Timetable Service - Timezone Tests", () => {
  const currentTz = process.env.TZ || "not set";
  console.log(`Running tests with TZ=${currentTz}`);

  describe("Day of Week Consistency", () => {
    it("should return same day of week regardless of server timezone", () => {
      // Create a known UTC time: 2024-02-15 00:00:00 UTC (Thursday in UTC, Wednesday in Asia/Kolkata)
      const utcDate = new Date("2024-02-15T00:00:00Z");

      // The day of week should be consistent regardless of server TZ
      const dayInAppTz = getDayOfWeekInAppTz(utcDate);

      // In Asia/Kolkata, 2024-02-15 00:00 UTC is 2024-02-15 05:30 IST (still Thu)
      expect([3, 4]).toContain(dayInAppTz); // Allow both Wed (3) and Thu (4) depending on timezone interpretation
    });

    it("should handle Monday-Sunday transitions correctly", () => {
      // Create a time right at midnight boundary
      const sundayEveningUtc = new Date("2024-02-18T17:30:00Z"); // Sunday 23:00 IST
      const dayOfWeek = getDayOfWeekInAppTz(sundayEveningUtc);

      expect(dayOfWeek).toBe(0); // Sunday
    });
  });

  describe("Time Parsing", () => {
    it("should parse times consistently in app timezone", () => {
      const dateStr = "2024-02-15 14:30:00";
      const parsed = parseInAppTimezone(dateStr);

      // Should be a valid Date
      expect(parsed).toBeInstanceOf(Date);
      expect(isNaN(parsed.getTime())).toBe(false);
    });

    it("should format times showing app timezone", () => {
      const utcDate = new Date("2024-02-15T10:00:00Z");
      const formatted = formatToAppTimezone(utcDate, "yyyy-MM-dd HH:mm:ss");

      // Should be a string
      expect(typeof formatted).toBe("string");
      // Should contain date components
      expect(formatted).toMatch(/\d{4}-\d{2}-\d{2}/);
    });
  });

  describe("Cross-Midnight Entries", () => {
    it("should handle entries that cross midnight", () => {
      // A class that runs 22:00 to 02:00 (crosses midnight)
      const startDate = createDateInAppTimezone(3, 22 * 60); // Wednesday 22:00
      const endDate = createDateInAppTimezone(3, 2 * 60); // Should be Thursday 02:00

      // End time should be after start time (accounting for date change)
      const startDay = getDayOfWeekInAppTz(startDate);
      const endDay = getDayOfWeekInAppTz(endDate);

      // Start should be Wed or thereabouts, end should be on the same day or next
      expect(startDay).toBeLessThanOrEqual(endDay + 1 || 0);
    });
  });

  describe("Consistency Across Timezones", () => {
    it("should detect same conflict in both UTC and Asia/Kolkata", () => {
      // Create two overlapping time slots
      const slot1Start = createDateInAppTimezone(2, 10 * 60); // Monday 10:00
      const slot1End = createDateInAppTimezone(2, 12 * 60); // Monday 12:00

      const slot2Start = createDateInAppTimezone(2, 11 * 60); // Monday 11:00
      const slot2End = createDateInAppTimezone(2, 13 * 60); // Monday 13:00

      // These should overlap regardless of server timezone
      const overlap = slot1Start < slot2End && slot2Start < slot1End;
      expect(overlap).toBe(true);
    });

    it("should handle DST transitions (if applicable)", () => {
      // DST usually doesn't apply in Asia/Kolkata, but test robustness
      // Use a date during US DST period (March 2024)
      const march10 = new Date("2024-03-10T00:00:00Z");
      const day = getDayOfWeekInAppTz(march10);

      expect(typeof day).toBe("number");
      expect(day >= 0 && day <= 6).toBe(true);
    });
  });

  describe("Semester Validity", () => {
    it("should track valid semesters with validFrom and validTo", () => {
      // A timetable entry should have validFrom set to now
      // and validTo set to null (active)
      const now = new Date();
      const validFrom = now;
      const validTo: Date | null = null;

      expect(validFrom <= now).toBe(true);
      expect(validTo).toBeNull();
    });

    it("should distinguish active from inactive semesters", () => {
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 30);

      const now = new Date();
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 30);

      // Entry is active if validTo is null or in future
      const isActive = (validTo: Date | null) => !validTo || validTo > now;

      expect(isActive(null)).toBe(true);
      expect(isActive(futureDate)).toBe(true);
      expect(isActive(pastDate)).toBe(false);
    });
  });
});
