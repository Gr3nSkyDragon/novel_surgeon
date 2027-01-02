import { t } from "../i18n";
import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import { TABLE_ACTS, alignColumns, tableLook } from "./table";

/** What can be done to the table the cursor is in. It stays open, since a row is seldom added alone. */
export function TableMenu({ editor }: { editor: Editor }) {
  const look = useEditorState({ editor, selector: ({ editor: page }) => tableLook(page) });
  if (!look) return null;
  const act = (label: string, act: keyof typeof TABLE_ACTS) => (
    <button type="button" role="menuitem" onClick={() => (TABLE_ACTS[act](editor), editor.view.focus())}>
      {label}
    </button>
  );
  return (
    <div className="popover-menu table-menu" role="menu" aria-label={t("Table")} onMouseDown={(event) => event.preventDefault()}>
      <div className="segmented" role="group" aria-label={t("Column")}>
        {([["left", "Left"], ["center", "Center"], ["right", "Right"]] as const).map(([side, name]) => (
          <button key={side} type="button" className={look.align === side ? "on" : ""} aria-pressed={look.align === side} onClick={() => alignColumns(editor, side === "left" ? null : side)}>
            {name}
          </button>
        ))}
      </div>
      <button type="button" role="menuitemcheckbox" aria-checked={look.head} className={look.head ? "on" : ""} onClick={() => TABLE_ACTS.head(editor)}>
        {t("Heading Row")}
      </button>
      {act(t("Add Row"), "row")}
      {act(t("Add Column"), "column")}
      <hr />
      {act(t("Delete Row"), "dropRow")}
      {act(t("Delete Column"), "dropColumn")}
      {act(t("Delete Table"), "drop")}
    </div>
  );
}
