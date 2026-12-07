import { formatCalendarDate, formatDate, formatDateAndTime, formatRate, formatTime } from "./payments.js";
import { notStartedYet } from "../components/provider-mode/ProviderUpcomingJobsWidget";

test("formatRate is display-only: literal peso strings, value unchanged", () => {
  expect(formatRate("35.00", "fixed")).toBe("₱35.00");
  expect(formatRate(2500, "fixed")).toBe("₱2,500.00");
  expect(formatRate("45.00", "hourly")).toBe("₱45.00/hr");
  expect(formatRate("17.50", "quote")).toBe("₱17.50");
  expect(formatRate(null, "fixed")).toBe("—");
});

test("dates use one en-PH format; calendar dates never shift a day", () => {
  expect(formatCalendarDate("2026-12-19")).toBe("Sat, Dec 19, 2026");
  expect(formatCalendarDate("2026-12-19T00:00:00.000Z")).toBe("Sat, Dec 19, 2026");
  expect(formatCalendarDate(null)).toBe("—");
  // 16:30 UTC is already Dec 7 in Manila.
  expect(formatDate("2026-12-06T16:30:00.000Z")).toBe("Mon, Dec 7, 2026");
  expect(formatDate("not a date")).toBe("—");
  expect(formatTime("13:05:00")).toBe("1:05 PM");
  expect(formatDateAndTime("2026-12-19", "10:00")).toBe("Sat, Dec 19, 2026 at 10:00 AM");
  expect(formatDateAndTime("2026-12-19", null)).toBe("Sat, Dec 19, 2026");
});

test("Mark as done stays disabled until the booking's start time", () => {
  const job = { scheduledStart: "2026-12-21T02:00:00.000Z" };
  expect(notStartedYet(job, new Date("2026-12-21T01:59:00.000Z"))).toBe(true);
  expect(notStartedYet(job, new Date("2026-12-21T02:00:00.000Z"))).toBe(false);
  expect(notStartedYet({ scheduledStart: null })).toBe(false); // no start time: leave it to the server
});
