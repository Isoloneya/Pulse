import ipaddr from "ipaddr.js";
export function publicIP(host: string) {
  if (!ipaddr.isValid(host)) return false;
  const ip = ipaddr.parse(host);
  if (ip.range() !== "unicast") return false;
  if (ip.kind() === "ipv6")
    return (
      /^[23][\da-f]{3}:/i.test(ip.toString()) &&
      !/^2001:(?:[0-9a-f]{1,2}|1[0-9a-f]{2}|db8):|^3fff:/i.test(ip.toString())
    );
  return !/^(192\.0\.0\.|192\.88\.99\.|168\.63\.129\.16$)/.test(ip.toString());
}
export function address(raw: string) {
  try {
    const url = new URL(raw);
    const h = url.hostname.replace(/^\[|\]$|\.$/g, "");
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.port ||
      raw.length > 2048
    )
      return null;
    if (
      ipaddr.isValid(h)
        ? !publicIP(h)
        : !h.includes(".") ||
          /(^|\.)(local|localhost|lan|internal|home|arpa)$/.test(h) ||
          !/^[a-z0-9.-]+$/i.test(h)
    )
      return null;
    return url;
  } catch {
    return null;
  }
}
