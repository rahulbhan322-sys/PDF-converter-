// Local dev: the API runs on its own port. In production the same server
// serves the site and the API, so requests go to the same address.
export const API_URL =
  import.meta.env.VITE_API_URL ??
  (import.meta.env.DEV ? "http://localhost:5000" : "");

/** Reads the server's error message, or falls back to a default one. */
export async function readError(
  response: Response,
  fallback: string
): Promise<string> {
  try {
    const data = await response.json();
    if (typeof data.message === "string" && data.message) return data.message;
  } catch {
    // The response was not JSON; use the fallback.
  }
  return fallback;
}

export function friendlyError(error: unknown): string {
  if (error instanceof TypeError) {
    return "Could not reach the server. Make sure the backend is running.";
  }
  return error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";
}
