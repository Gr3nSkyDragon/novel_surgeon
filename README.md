# Bookplate

A local writing desk for a book stored as a folder of Markdown chapters.

## Desktop window

```powershell
npm install
npm run desktop
```

That opens Bookplate in its own window. The Tauri shell in `src-tauri` is the longer-term desktop build. It needs the Visual Studio C++ workload because Windows does not currently have `link.exe`.

## Browser

```powershell
npm run dev
```

Then open http://127.0.0.1:1420. `Try a sample` opens a book in memory until you save it to a folder.

## What a project folder contains

`project.json` keeps the order, color tags, outline, boards, and theme. `chapters/` holds one Markdown file per chapter, with a zero-padded prefix so the files stay in reading order. `bluepencil.toml` points the Blue Pencil CLI at those chapters. Mood-board pictures live in `assets/`.

## Checks

```powershell
npm test
```
