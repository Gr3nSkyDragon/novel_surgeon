import { describe, expect, it } from "vitest";
import { pageTitle, readSavedPage } from "./savedPage";

const bytes = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;
/** A page as Safari saves it, with one picture. */
const WEBARCHIVE = "YnBsaXN0MDDSAQIDDF8QD1dlYk1haW5SZXNvdXJjZV8QD1dlYlN1YnJlc291cmNlc9QEBQYHCAkKC18QD1dlYlJlc291cmNlRGF0YV8QE1dlYlJlc291cmNlTUlNRVR5cGVfEBtXZWJSZXNvdXJjZVRleHRFbmNvZGluZ05hbWVeV2ViUmVzb3VyY2VVUkxPEEg8aHRtbD48dGl0bGU+VGlkZSAmYW1wOyBtb29uPC90aXRsZT48Ym9keT48aW1nIHNyYz0icGljLnBuZyI+PHA+Wm/DqzwvcD5ZdGV4dC9odG1sVVVURi04XxAWaHR0cHM6Ly9leGFtcGxlLmNvbS9hL6EN0wQFBw4PEENQTkdZaW1hZ2UvcG5nXxAdaHR0cHM6Ly9leGFtcGxlLmNvbS9hL3BpYy5wbmcACAANAB8AMQA6AEwAYgCAAI8A2gDkAOoBAwEFAQwBEAEaAAAAAAAAAgEAAAAAAAAAEQAAAAAAAAAAAAAAAAAAATo=";

describe("saved web pages", () => {
  it("reads plain HTML and where it came from", () => {
    const page = readSavedPage("a.html", bytes("<!-- saved from url=(0020)https://example.com/x -->\n<title> Harbor\n&#8211; lights</title>"));
    expect(page.url).toBe("https://example.com/x");
    expect(pageTitle(page.html)).toBe("Harbor – lights");
  });
  it("reads a browser's single file, with its pictures and styles inside", () => {
    const parts = ["Content-Type: text/html; charset=utf-8\r\nContent-Transfer-Encoding: quoted-printable\r\nContent-Location: https://example.com/a/\r\n\r\n<link rel=3D\"stylesheet\" href=3D\"cid:css@x\"><img src=3D\"b.png\">Zo=C3=AB is=\r\n here", "Content-Type: text/css\r\nContent-ID: <css@x>\r\n\r\np{background:url(\"https://example.com/a/b.png\")}", "Content-Type: image/png\r\nContent-Transfer-Encoding: base64\r\nContent-Location: https://example.com/a/b.png\r\n\r\nUE5H"];
    const { html, url } = readSavedPage("a.mhtml", bytes(`From: <Saved>\r\nContent-Type: multipart/related;\r\n\ttype="text/html"; boundary="XX"\r\n\r\n--XX\r\n${parts.join("\r\n--XX\r\n")}\r\n--XX--`));
    expect(url).toBe("https://example.com/a/");
    expect(html).toBe('<style>p{background:url("data:image/png;base64,UE5H")}</style><img src="data:image/png;base64,UE5H">Zoë is here');
  });
  it("reads Safari's archives", () => {
    const { html, url } = readSavedPage("a.webarchive", Uint8Array.from(atob(WEBARCHIVE), (char) => char.charCodeAt(0)).buffer);
    expect([url, pageTitle(html)]).toEqual(["https://example.com/a/", "Tide & moon"]);
    expect(html).toContain('<img src="data:image/png;base64,UE5H"><p>Zoë</p>');
    expect(() => readSavedPage("b.webarchive", bytes("nothing"))).toThrow("could not be read");
  });
});
