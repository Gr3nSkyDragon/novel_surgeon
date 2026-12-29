// Each button names what it shows, as data-tab="set:item"; the matching parts
// of the page carry data-view="set:item". One item in each set shows at a time.
document.addEventListener("click", (event) => {
  const tab = event.target.closest("[data-tab]");
  if (tab) {
    const set = tab.dataset.tab.split(":")[0] + ":";
    for (const b of document.querySelectorAll(`[data-tab^="${set}"]`)) b.setAttribute("aria-pressed", String(b === tab));
    for (const v of document.querySelectorAll(`[data-view^="${set}"]`)) v.hidden = v.dataset.view !== tab.dataset.tab;
  }

  const enlarge = event.target.closest("[data-enlarge]");
  if (enlarge) {
    const feature = enlarge.closest(".feature");
    const big = !feature.classList.contains("big");
    for (const f of document.querySelectorAll(".feature")) {
      const on = f === feature && big;
      const button = f.querySelector("[data-enlarge]");
      f.classList.toggle("big", on);
      // The phone screenshots have no Enlarge button.
      if (!button) continue;
      button.textContent = on ? "Make Smaller" : "Enlarge";
      button.setAttribute("aria-label", on ? "Make the screenshot smaller" : "Enlarge the screenshot");
    }
  }
});

// A link to one book, as the app has, opens the drawer it is in.
function openDrawer() {
  const found = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  const view = found && found.closest("[data-view]");
  if (!view) return;
  document.querySelector(`[data-tab="${view.dataset.view}"]`)?.click();
  found.scrollIntoView({ block: "center" });
}
addEventListener("hashchange", openDrawer);
openDrawer();

// Hidden screenshots wait to load until someone heads for that section's buttons.
for (const feature of document.querySelectorAll(".feature")) {
  const load = () => feature.querySelectorAll("img").forEach((img) => (img.loading = "eager"));
  feature.addEventListener("pointerover", load, { once: true });
  feature.addEventListener("focusin", load, { once: true });
}

// The download buttons get the newest file of their kind, whose name changes with
// every version. Until this answers, or if it can't, they open the releases page.
const files = document.querySelectorAll("[data-file]");
if (files.length || document.querySelector("[data-after]")) fetch("https://api.github.com/repos/Gr3nSkyDragon/novel_surgeon/releases?per_page=5")
  .then((answer) => (answer.ok ? answer.json() : []))
  .then((releases) => {
    // “(coming soon)” goes once there is a release after the one it names.
    const newest = releases.find((release) => !release.draft && !release.prerelease)?.tag_name.replace("v", "") ?? "0";
    for (const soon of document.querySelectorAll("[data-after]")) {
      soon.hidden = newest.localeCompare(soon.dataset.after, "en", { numeric: true }) > 0;
    }
    // A new release gets its phone app last, so the one before may still have the newest.
    const assets = releases.filter((release) => !release.draft && !release.prerelease).flatMap((release) => release.assets);
    for (const link of files) {
      const file = assets.find((asset) => asset.name.endsWith(link.dataset.file));
      if (file) link.href = file.browser_download_url;
    }
  })
  .catch(() => {});
