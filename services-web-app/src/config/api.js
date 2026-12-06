// Base URL of the backend. `??` (not `||`) so an empty REACT_APP_API_BASE_URL means
// "same origin", which is how the single-origin test site is built.
export const API_BASE_URL = process.env.REACT_APP_API_BASE_URL ?? "http://localhost:3000";
