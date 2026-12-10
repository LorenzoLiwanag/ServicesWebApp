import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AdminNavbar from "./AdminNavbar";

jest.mock("../shared/NotificationBell.jsx", () => () => null);

test("admin navbar links to /profile", () => {
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><AdminNavbar /></MemoryRouter>);
  expect(screen.getByRole("link", { name: "My Profile" })).toHaveAttribute("href", "/profile");
});
