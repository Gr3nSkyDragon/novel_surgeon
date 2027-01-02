/** The sample book on the website: the whole app in a browser, opened at a book. See demo/library.ts. */
type Same = typeof import("./library") extends typeof import("../src/storage/library") ? true : never;
const _same: Same = true;

// There is no app around the page to answer these.
const ask = window.fetch.bind(window);
window.fetch = (to, options) => (new URL(to instanceof Request ? to.url : to, location.href).pathname.startsWith("/api/") ? Promise.resolve(Response.json({ error: "That needs the desktop app." }, { status: 404 })) : ask(to, options));

// Dictation says it is only in the desktop app, so it must not ask for the microphone first.
if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream;
try {
  // A visit starts at the novels, where the book that opens is.
  localStorage.removeItem("novel-surgeon.home-page");
  localStorage.setItem("novel-surgeon.dictation-ready", "yes");
  // The natural voices are left out, so Read Aloud starts with the computer's own.
  if (!localStorage.getItem("novel-surgeon.reading")) localStorage.setItem("novel-surgeon.reading", JSON.stringify({ voice: "system:", speed: 1 }));
} catch {
  // Only changes what the two say first.
}

const watch = new MutationObserver(() => {
  const book = document.querySelector<HTMLButtonElement>('[aria-label="Open Tourmalin’s Time Cheques"]');
  if (!book) return;
  watch.disconnect();
  book.click();
});
watch.observe(document, { childList: true, subtree: true });

void import("../src/main");
