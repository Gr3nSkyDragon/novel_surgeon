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

## Projects folder

New projects are created in `Documents\Bookplate`. The welcome page lists every project folder there, so a previous book can be opened without the file picker. Delete on that list removes the project folder. `Open another folder` still opens a project stored somewhere else.

## What a project folder contains

`project.json` keeps the order, tags, outline, boards, and theme. `chapters/` holds one Markdown file per chapter, with a zero-padded prefix so the files stay in reading order. `bluepencil.toml` points the Blue Pencil CLI at those chapters. Mood-board pictures live in `assets/`.

## Checks

```powershell
npm test
```
