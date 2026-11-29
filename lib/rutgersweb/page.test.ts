import { beforeEach, describe, expect, it, vi } from "vitest";

import { __resetPageCache, allowedUrl, extractPage, readRutgersPage } from "./page";

function html(body: string, title = "Registrar") {
  return `<html><head><title>${title}</title><script>alert(1)</script></head><body>
    <nav><a href="/menu">Menu</a></nav><main>${body}</main><footer>Footer</footer></body></html>`;
}

function fakeFetch(pages: Record<string, { status?: number; body?: string; type?: string; location?: string }>) {
  return vi.fn(async (url: string) => {
    const page = pages[url];
    if (!page) return new Response("missing", { status: 404, headers: { "content-type": "text/html" } });
    const headers: Record<string, string> = { "content-type": page.type ?? "text/html; charset=utf-8" };
    if (page.location) headers.location = page.location;
    return new Response(page.body ?? "", { status: page.status ?? 200, headers });
  }) as unknown as typeof fetch;
}

describe("allowedUrl", () => {
  it("allows rutgers.edu and its subdomains over https", () => {
    expect(allowedUrl("https://scheduling.rutgers.edu/calendars")?.href).toBe("https://scheduling.rutgers.edu/calendars");
    expect(allowedUrl("http://rutgers.edu/")?.protocol).toBe("https:");
  });

  it("rejects look-alikes, credentials, ports and other schemes", () => {
    for (const url of [
      "https://rutgers.edu.evil.com/",
      "https://evilrutgers.edu/",
      "https://user:pw@cs.rutgers.edu/",
      "https://cs.rutgers.edu:8443/",
      "file:///etc/passwd",
      "javascript:alert(1)",
      "not a url",
    ]) expect(allowedUrl(url)).toBeNull();
  });
});

describe("extractPage", () => {
  it("keeps main text and Rutgers links, drops scripts, nav and footer", () => {
    const page = extractPage(
      html(`<h2>Withdrawal</h2><p>Last day to withdraw: Nov 9 &amp; no refund.</p>
        <a href="/calendar">Academic calendar</a><a href="https://evil.com/x">Bad</a>`),
      "https://nbregistrar.rutgers.edu/withdraw",
    );
    expect(page.title).toBe("Registrar");
    expect(page.text).toContain("## Withdrawal");
    expect(page.text).toContain("Last day to withdraw: Nov 9 & no refund.");
    expect(page.text).not.toMatch(/alert|Menu|Footer/);
    expect(page.links).toEqual([{ text: "Academic calendar", url: "https://nbregistrar.rutgers.edu/calendar" }]);
  });
});

describe("readRutgersPage", () => {
  beforeEach(() => __resetPageCache());

  it("reads an allowed page", async () => {
    const fetchImpl = fakeFetch({ "https://cs.rutgers.edu/a": { body: html("<p>Hello CS</p>") } });
    const page = await readRutgersPage("https://cs.rutgers.edu/a", fetchImpl);
    expect(page.status).toBe("ok");
    expect(page.text).toBe("Hello CS");
  });

  it("never fetches a non-Rutgers URL", async () => {
    const fetchImpl = fakeFetch({});
    expect((await readRutgersPage("https://example.com", fetchImpl)).status).toBe("not_allowed");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("follows Rutgers redirects and stops at one that leaves rutgers.edu", async () => {
    const fetchImpl = fakeFetch({
      "https://a.rutgers.edu/": { status: 301, location: "https://b.rutgers.edu/page" },
      "https://b.rutgers.edu/page": { body: html("<p>Moved here</p>") },
      "https://c.rutgers.edu/": { status: 302, location: "https://evil.com/" },
    });
    expect((await readRutgersPage("https://a.rutgers.edu/", fetchImpl)).text).toBe("Moved here");
    expect((await readRutgersPage("https://c.rutgers.edu/", fetchImpl)).status).toBe("not_allowed");
  });

  it("explains login pages, PDFs and missing pages", async () => {
    const fetchImpl = fakeFetch({
      "https://sims.rutgers.edu/": { status: 403 },
      "https://cs.rutgers.edu/f.pdf": { type: "application/pdf", body: "%PDF" },
    });
    expect((await readRutgersPage("https://sims.rutgers.edu/", fetchImpl)).status).toBe("not_readable");
    expect((await readRutgersPage("https://cs.rutgers.edu/f.pdf", fetchImpl)).status).toBe("not_readable");
    expect((await readRutgersPage("https://cs.rutgers.edu/nope", fetchImpl)).status).toBe("not_found");
  });
});
