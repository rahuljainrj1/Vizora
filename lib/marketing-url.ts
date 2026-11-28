export function getMarketingOrigin(): string | undefined {
  const value = process.env.NEXT_PUBLIC_APP_URL;
  if (!value) return undefined;

  try {
    const url = new URL(value);
    const host = url.hostname.replace(/\.$/, "");
    if (
      url.protocol === "https:" &&
      host.includes(".") &&
      !/^[\d.]+$/.test(host) &&
      !host.endsWith(".localhost") &&
      !host.endsWith(".local") &&
      url.pathname === "/" &&
      !url.search && !url.hash && !url.username && !url.password
    ) {
      return url.origin;
    }
  } catch {
    return undefined;
  }
}
