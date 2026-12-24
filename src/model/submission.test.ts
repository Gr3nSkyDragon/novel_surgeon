import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { bookFromProject } from "./book";
import { buildDocx } from "./exportDocx";
import { createSample } from "./sample";
import { aboutWords, parseSubmission, submissionOf, surnameOf } from "./submission";

describe("Standard Manuscript Format", () => {
  it("guesses what goes in the header, until the writer says", () => {
    expect([surnameOf("Mara Quill"), surnameOf("Tom Reed, Jr."), surnameOf("")]).toEqual(["Quill", "Reed", ""]);
    const { project } = createSample();
    expect(submissionOf({ ...project, title: "The Mill" }, "Mara Quill", "x@y")).toMatchObject({ author: "Mara Quill", surname: "Quill", title: "The Mill", contact: "x@y", font: "Times New Roman" });
    expect(submissionOf({ ...project, submission: { surname: "", title: "MILL" } }, "Mara Quill", "")).toMatchObject({ surname: "", title: "MILL" });
    expect(parseSubmission({ author: "A", font: "Comic Sans", surname: 3 })).toEqual({ author: "A" });
  });

  it("rounds the word count", () => {
    expect([aboutWords(82311), aboutWords(5260), aboutWords(3)]).toEqual(["About 82,000 words", "About 5,300 words", "About 10 words"]);
  });

  it("is double-spaced on letter pages, with a title page and a numbered header", async () => {
    const { project } = createSample();
    const first = project.chapters[0].id;
    const book = bookFromProject(project, { [first]: "She *ran*^[A note.].\n\n---\n\nEnd." });
    const zip = await JSZip.loadAsync(await buildDocx("The Mill", book, { submission: { author: "Mara Quill", contact: "Mara Quill\nLeeds", surname: "Quill", title: "The Mill", font: "Times New Roman" } }));
    const text = async (name: string) => (await zip.file(name)!.async("string"));
    const body = await text("word/document.xml");
    expect(body).toMatch(/w:w="12240" w:h="15840"/);
    expect(body).toMatch(/w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/);
    expect(body).toMatch(/<w:spacing w:after="0" w:before="0" w:line="480"/);
    expect(body).toContain("by Mara Quill");
    expect(body).toContain("About 10 words");
    expect(body).toContain(">#<");
    // Only the pages after the title page have the header.
    expect(body.match(/<w:headerReference/g)).toHaveLength(1);
    expect(await text("word/header1.xml")).toMatch(/Quill \/ THE MILL \/ .*PAGE/s);
    expect(await text("word/styles.xml")).toMatch(/Times New Roman.*w:sz w:val="24"/s);
    expect(await text("word/footnotes.xml")).toContain("A note.");
  });
});
