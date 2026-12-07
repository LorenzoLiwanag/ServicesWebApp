const pesoFormat = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });

export const formatPeso = (amount) =>
  amount === null || amount === undefined ? "—" : pesoFormat.format(amount);

// Payment deadlines are Manila time regardless of where the viewer is.
export const formatManilaDateTime = (value) =>
  value
    ? new Date(value).toLocaleString("en-PH", {
        timeZone: "Asia/Manila",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "—";

// "YYYY-MM-DD" from the API is a calendar date, not an instant: parse it as local.
export const parseCalendarDate = (dateStr) => new Date(`${String(dateStr).slice(0, 10)}T00:00`);

// Display-only price: "₱1,234.00" or "₱45.00/hr". Never changes the value.
export const formatRate = (amount, pricingType) =>
  pricingType === "hourly" ? `${formatPeso(amount)}/hr` : formatPeso(amount);

// The one date format for the app (en-PH, unambiguous): "Sat, Dec 19, 2026".
const DATE_OPTIONS = { weekday: "short", month: "short", day: "numeric", year: "numeric" };
const validDate = (d) => (Number.isNaN(d.getTime()) ? null : d);

// A booking's requested date ("YYYY-MM-DD"): a calendar date, shown as-is.
export const formatCalendarDate = (dateStr) => {
  const d = dateStr && validDate(parseCalendarDate(dateStr));
  return d ? d.toLocaleDateString("en-PH", DATE_OPTIONS) : "—";
};

// A timestamp (created_at, sent_at…): an instant, shown as its Manila date.
export const formatDate = (value) => {
  const d = value && validDate(new Date(value));
  return d ? d.toLocaleDateString("en-PH", { ...DATE_OPTIONS, timeZone: "Asia/Manila" }) : "—";
};

// "HH:MM[:SS]" wall-clock time from the API → "1:05 PM".
export const formatTime = (timeStr) => {
  if (!timeStr) return "";
  const [h, m] = String(timeStr).split(":").map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" });
};

// "Sat, Dec 19, 2026 at 10:00 AM" (time optional).
export const formatDateAndTime = (dateStr, timeStr) =>
  timeStr ? `${formatCalendarDate(dateStr)} at ${formatTime(timeStr)}` : formatCalendarDate(dateStr);

// Preview for the accept dialog only. Mirrors Backend/src/utils/money.js, which
// recomputes and locks the real amounts when the provider accepts.
export const previewAmounts = (total, feeRate) => {
  const cents = Math.round(Number(total) * 100);
  if (!Number.isFinite(cents) || cents <= 0) return null;
  const deposit = Math.ceil(cents / 2);
  const fee = Math.floor((cents * Math.round(Number(feeRate) * 1000) + 500) / 1000);
  return {
    total: cents / 100,
    deposit: deposit / 100,
    fee: fee / 100,
    payout: (deposit - fee) / 100,
    balance: (cents - deposit) / 100,
  };
};

export const previewHourlyTotal = (hours, rate) =>
  Math.floor((Math.round(Number(hours) * 100) * Math.round(Number(rate) * 100) + 50) / 100) / 100;

export const PLATFORM_GCASH = {
  name: process.env.REACT_APP_GCASH_NAME || "",
  number: process.env.REACT_APP_GCASH_NUMBER || "",
  qrSrc: `${process.env.PUBLIC_URL || ""}/gcash-qr.png`,
};
