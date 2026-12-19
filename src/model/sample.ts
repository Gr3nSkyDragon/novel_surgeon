import { addMajor, addSub, setNodeTags } from "./board";
import { addChapter, createEmptyProject, renameChapter, setChapterColor, setSynopsis } from "./project";
import type { Project } from "./types";

const RIVER = `The river was cold, and the river kept the cold long after the sun had gone. Mara stood on the bank and watched the water take the last of the light.

She had come back because the letter said she should. The letter was very short. It was really only one line.

---

"Come home," it said.`;

const LETTER = `The letter waited on the table, folded twice and a little damp at the corner. Julian had not opened it. He already knew the hand.

He walked the length of the room and back again. The boards were loud. He did not want the boards to be loud.`;

const RETURN = `Mara took the long road because the short one flooded in spring. The river was beside her the whole way, bright and indifferent.`;

const ROAD = `Julian left before dawn. He told himself he was only walking. The letter was in his coat, and he did not take it out.`;

export function createSample(): { project: Project; texts: Record<string, string> } {
  const created = createEmptyProject("The River Road");
  let project = created.project;
  const texts = { ...created.texts };
  const firstId = project.chapters[0].id;
  project = renameChapter(project, firstId, "The River");
  project = setSynopsis(project, firstId, "Mara returns to the water.");
  texts[firstId] = RIVER;
  project = paint(project, firstId, "Red");

  project = paintChapter(project, texts, "The Letter", LETTER, "Gold");
  project = paintChapter(project, texts, "The Return", RETURN, "Red");
  project = paintChapter(project, texts, "The Road", ROAD, "Gold");

  project = {
    ...project,
    boards: [{ id: "board_sample", name: "People", kind: "brainstorm", nodes: [] }],
  };
  project = addMajor(project, "board_sample", "Mara");
  project = addMajor(project, "board_sample", "Julian");
  const mara = project.boards[0]?.nodes.find((node) => node.label === "Mara");
  const julian = project.boards[0]?.nodes.find((node) => node.label === "Julian");
  if (mara) project = addSub(project, "board_sample", mara.id);
  const sub = project.boards[0]?.nodes.find((node) => node.kind === "sub");
  if (sub) {
    project = setNodeTags(
      project,
      "board_sample",
      sub.id,
      [mara?.id, julian?.id].filter((id): id is string => Boolean(id)),
    );
    project = {
      ...project,
      boards: project.boards.map((board) =>
        board.id === "board_sample"
          ? {
              ...board,
              nodes: board.nodes.map((node) =>
                node.id === sub.id
                  ? { ...node, label: "The letter", text: "It pulls them back to the same town.", x: 220, y: 280 }
                  : node,
              ),
            }
          : board,
      ),
    };
  }
  return { project, texts };
}

function paintChapter(
  project: Project,
  texts: Record<string, string>,
  title: string,
  prose: string,
  color: string,
): Project {
  const added = addChapter(project, title);
  texts[added.id] = prose;
  return paint(added.project, added.id, color);
}

function paint(project: Project, chapterId: string, color: string): Project {
  const tag = project.colorTags.find((item) => item.name === color);
  return tag ? setChapterColor(project, chapterId, tag.id) : project;
}
