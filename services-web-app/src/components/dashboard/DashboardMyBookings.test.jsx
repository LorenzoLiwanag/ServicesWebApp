import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import DashboardMyBookings from "./DashboardMyBookings";
import { cancelBooking, fetchCancelPreview, fetchClientBookings } from "../../api/bookings.js";

jest.mock("../../api/bookings.js", () => ({
  cancelBooking: jest.fn(),
  fetchCancelPreview: jest.fn(),
  fetchClientBookings: jest.fn(),
  confirmWorkDone: jest.fn(),
  reportProblem: jest.fn(),
}));

jest.mock("../messaging/ContactModal", () => () => null);
jest.mock("../booking/BookModal", () => () => null);
jest.mock("../booking/BookingStatusBadge", () => ({ status }) => <span>{status}</span>);

const bookings = [
  {
    bookingId: 1,
    status: "pending",
    requestedDate: "2026-06-15",
    requestedTime: "09:00",
    serviceTitle: "Window Cleaning",
    providerName: "Provider One",
    serviceId: 101,
  },
  {
    bookingId: 2,
    status: "accepted",
    requestedDate: "2026-06-16",
    requestedTime: "13:00",
    serviceTitle: "Garden Maintenance",
    providerName: "Provider Two",
    serviceId: 102,
    depositAmount: "475.00",
    balanceOnSite: "475.00",
    depositDueAt: "2026-06-14T04:00:00.000Z",
    depositStatus: null,
  },
  {
    bookingId: 3,
    status: "completed",
    requestedDate: "2026-06-01",
    serviceTitle: "Home Cleaning",
    providerName: "Provider Three",
    serviceId: 103,
  },
  {
    bookingId: 4,
    status: "completed",
    requestedDate: "2026-05-28",
    serviceTitle: "Plumbing Repair",
    providerName: "Provider Four",
    serviceId: 104,
  },
];

beforeEach(() => {
  fetchClientBookings.mockResolvedValue(bookings);
  cancelBooking.mockResolvedValue({});
  fetchCancelPreview.mockResolvedValue({ by: "client", paid: false, late: false, depositAmount: 0 });
});

afterEach(() => {
  jest.clearAllMocks();
});

test("lists active and completed bookings in plain regions, with no inner scroller", async () => {
  render(<DashboardMyBookings />);

  const activeBookings = await screen.findByRole("region", { name: "Active bookings" });
  const recentServices = screen.getByRole("region", { name: "Recent services" });

  expect(activeBookings).not.toHaveClass("bookings-scroll-region");
  expect(activeBookings).not.toHaveAttribute("tabindex");
  expect(within(activeBookings).getByText("Window Cleaning")).toBeInTheDocument();
  expect(within(activeBookings).getByText("Garden Maintenance")).toBeInTheDocument();
  expect(within(recentServices).getByText("Home Cleaning")).toBeInTheDocument();
  expect(within(recentServices).getByText("Plumbing Repair")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /view all bookings/i })).not.toBeInTheDocument();
});

test("puts the booking that needs a deposit first, with a pay action that reaches the form", async () => {
  render(<DashboardMyBookings />);

  const activeBookings = await screen.findByRole("region", { name: "Active bookings" });
  const services = within(activeBookings).getAllByText(/Window Cleaning|Garden Maintenance/).map((n) => n.textContent);
  expect(services).toEqual(["Garden Maintenance", "Window Cleaning"]);

  const pay = within(activeBookings).getByRole("button", { name: /^Pay ₱475\.00 deposit by / });
  const field = screen.getByLabelText("Payment screenshot");
  field.scrollIntoView = jest.fn();
  fireEvent.click(pay);
  expect(field).toHaveFocus();
});

test("shows no review button on completed bookings (DEC-014)", async () => {
  render(<DashboardMyBookings />);
  await screen.findByText("Home Cleaning");
  expect(screen.queryByRole("button", { name: /review/i })).not.toBeInTheDocument();
});

test("preserves booking cancellation from the dashboard", async () => {
  render(<DashboardMyBookings />);

  const row = (await screen.findByText("Window Cleaning")).closest(".booking-row");
  fireEvent.click(within(row).getByRole("button", { name: "Cancel" }));
  fireEvent.click(await screen.findByRole("button", { name: "Yes, Cancel" }));

  await waitFor(() => {
    expect(cancelBooking).toHaveBeenCalledWith(1);
    expect(fetchClientBookings).toHaveBeenCalledTimes(2);
  });
});
