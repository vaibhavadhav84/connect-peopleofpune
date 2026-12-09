export function realtimeOrigin() {
  const configured = process.env.PUBLIC_REALTIME_ORIGIN;
  if (!configured) return process.env.NODE_ENV === "development" ? "http://127.0.0.1:3001" : "";
  const url = new URL(configured);
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/" ||
    !(url.protocol === "https:" || (loopback && url.protocol === "http:"))
  ) {
    throw new Error("Invalid public realtime origin");
  }
  return url.origin;
}
