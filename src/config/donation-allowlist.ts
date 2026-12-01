const DONATION_HOSTS = new Set([
  "ko-fi.com",
  "www.ko-fi.com",
  "buymeacoffee.com",
  "www.buymeacoffee.com",
  "paypal.me",
  "www.paypal.me",
  "github.com",
  "www.github.com",
  "patreon.com",
  "www.patreon.com"
]);

export function isAllowedDonationUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (!DONATION_HOSTS.has(host)) return false;
    if (host.endsWith("github.com")) {
      const parts = parsed.pathname.split("/").filter(Boolean);
      return parts.length >= 2 && parts[0] === "sponsors";
    }
    return true;
  } catch {
    return false;
  }
}
