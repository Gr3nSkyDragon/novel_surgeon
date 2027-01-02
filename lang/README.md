# Translating Novel Surgeon

Each `.json` file here is a language for both apps: the desktop app and Apprentice. To add one, use its [language code](https://developer.mozilla.org/en-US/docs/Glossary/BCP_47_language_tag), such as `fr`:

```bash
npm install
npm run language -- fr
```

That makes `lang/fr.json`, with every text in the interface on the left and an empty space for yours on the right. Run it again after the English changes: it adds what is new and keeps what you have.

- Leave a text empty, and it shows in English.
- Keep `{blanks}` as they are. They can go in any order.
- A text that counts something has a form for each way your language counts, such as `one`, `few`, and `other`.
- Arabic, Hebrew, and other right-to-left languages turn the window round by themselves.

To see it, run `npm run dev` and pick it in Settings > Desk > Language. Two trial languages are listed there too. They show texts that can't be translated yet, and boxes too small for longer words.

`en.json` is made from the code, so don't edit it by hand.
