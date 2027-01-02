import { t } from "../i18n";
import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import { useRef, useState, type ReactNode } from "react";
import { serializeInlines } from "../model/markdown";
import { SYMBOL_TABS, usedSymbol } from "../model/symbols";
import { toolOf, type ToolId } from "../model/toolbar";
import { setAppearance, useAppearance } from "../state/appearance";
import { requestPlaceholder } from "../state/placeholder";
import { boxAt } from "./box";
import { BoxMenu, VerseMenu } from "./BoxMenu";
import { TableMenu } from "./TableMenu";
import { inTable, insertTable } from "./table";
import { insertSceneBreak, isSource, toggleAsterisks, toggleMarks } from "./editorText";
import { BoxIcon, ChevronDownIcon, ChevronUpIcon, FlagIcon, FootnoteIcon, ImageIcon, PoetryIcon, ScissorsIcon, SigmaIcon, TableIcon, ThesaurusIcon } from "./Icons";
import { useDismiss } from "./useDismiss";
import { toggleVerse } from "./verse";

/** What each button shows, here and where they are arranged in Settings. */
export const TOOL_FACES: Record<ToolId, ReactNode> = {
  bold: <strong>{t("B")}</strong>,
  italic: <em>{t("I")}</em>,
  underline: <u>{t("U")}</u>,
  strike: <s>{t("S")}</s>,
  scene: "⁂",
  symbols: <SigmaIcon size={16} />,
  image: <ImageIcon size={16} />,
  boxes: <BoxIcon size={16} />,
  table: <TableIcon size={16} />,
  verse: <PoetryIcon size={16} />,
  footnote: <FootnoteIcon size={16} />,
  thesaurus: <ThesaurusIcon size={16} />,
  placeholder: <FlagIcon size={16} />,
  cut: <ScissorsIcon size={16} />,
};
export const toolClass = (id: ToolId) => (["bold", "italic", "underline", "strike"].includes(id) ? "toolbar-mark" : "toolbar-icon");
/** A button here must not take the cursor off the page. */
const stay = (event: { preventDefault: () => void }) => event.preventDefault();

/** A button that opens a menu under it. */
function MenuTool({ id, on, children }: { id: ToolId; on?: boolean; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const { label } = toolOf(id);
  useDismiss(open, () => setOpen(false), wrap);
  return (
    <span className="popover-wrap" ref={wrap}>
      <button type="button" className={`toolbar-icon${on ? " on" : ""}`} aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} onMouseDown={stay} onClick={() => setOpen((value) => !value)}>
        {TOOL_FACES[id]}
      </button>
      {open && children(() => setOpen(false))}
    </span>
  );
}

function SymbolsMenu({ onPick }: { onPick: (symbol: string) => void }) {
  const { recentSymbols } = useAppearance();
  const [tab, setTab] = useState(SYMBOL_TABS[0].id);
  // The row stays as it was opened, so nothing moves under the pointer.
  const [recent] = useState(recentSymbols);
  const sets = SYMBOL_TABS.find((item) => item.id === tab)!.sets;
  const row = (label: string, items: string[]) => (
    <div key={label} className="symbol-set" role="group" aria-label={label}>
      <span className="muted">{label}</span>
      <div>
        {items.map((symbol) => (
          <button key={symbol} type="button" onClick={() => onPick(symbol)}>
            {symbol}
          </button>
        ))}
      </div>
    </div>
  );
  return (
    <div className="popover-menu symbols-menu" role="dialog" aria-label={t("Symbols")} onMouseDown={stay}>
      <div className="segmented" role="group" aria-label={t("Kind")}>
        {SYMBOL_TABS.map((item) => (
          <button key={item.id} type="button" className={tab === item.id ? "on" : ""} aria-pressed={tab === item.id} onClick={() => setTab(item.id)}>
            {item.label}
          </button>
        ))}
      </div>
      <div className={`symbol-sets ${tab}`}>
        {recent.length > 0 && row("Recent", recent)}
        {sets.map((set) => row(set.label, set.items))}
      </div>
    </div>
  );
}

export function EditorToolbar({ editor, onCut, onFootnote, onThesaurus, onImage }: { editor: Editor; /** Left out where there is no Cut Content to go to. */ onCut?: () => void; onFootnote: () => void; onThesaurus: () => void; onImage: () => void }) {
  const { toolbar, toolbarOpen, recentSymbols } = useAppearance();
  const source = isSource(editor.schema);
  const state = useEditorState({
    editor,
    selector: ({ editor: page }) => ({ bold: page.isActive("bold"), italic: page.isActive("italic"), underline: page.isActive("underline"), strike: page.isActive("strike"), verse: page.isActive("verse"), box: boxAt(page), table: inTable(page), selected: !page.state.selection.empty }),
  });
  const insert = (symbol: string) => {
    editor.view.dispatch(editor.state.tr.insertText(source ? serializeInlines([{ text: symbol }]) : symbol).scrollIntoView());
    editor.view.focus();
    setAppearance({ recentSymbols: usedSymbol(recentSymbols, symbol) });
  };
  const acts: Partial<Record<ToolId, () => void>> = {
    bold: () => (source ? toggleAsterisks(editor, "**") : editor.chain().focus().toggleBold().run()),
    italic: () => (source ? toggleAsterisks(editor, "*") : editor.chain().focus().toggleItalic().run()),
    underline: () => (source ? toggleMarks(editor, "<u>", "</u>") : editor.chain().focus().toggleUnderline().run()),
    strike: () => (source ? toggleMarks(editor, "~~", "~~") : editor.chain().focus().toggleStrike().run()),
    scene: () => insertSceneBreak(editor),
    image: onImage,
    table: () => insertTable(editor),
    verse: () => toggleVerse(editor),
    footnote: onFootnote,
    thesaurus: onThesaurus,
    placeholder: () => {
      editor.commands.focus();
      requestPlaceholder();
    },
    cut: onCut,
  };
  const pressed: Partial<Record<ToolId, boolean>> = { bold: state.bold, italic: state.italic, underline: state.underline, strike: state.strike };
  const tool = (id: ToolId) => {
    if (id === "symbols") return <MenuTool key={id} id={id}>{() => <SymbolsMenu onPick={insert} />}</MenuTool>;
    if (id === "boxes") {
      return (
        <MenuTool key={id} id={id} on={!!state.box}>
          {(close) => <BoxMenu editor={editor} onClose={close} />}
        </MenuTool>
      );
    }
    if (id === "table" && state.table) {
      return (
        <MenuTool key={id} id={id} on>
          {() => <TableMenu editor={editor} />}
        </MenuTool>
      );
    }
    if (id === "verse" && state.verse) {
      return (
        <MenuTool key={id} id={id} on>
          {(close) => <VerseMenu editor={editor} onClose={close} />}
        </MenuTool>
      );
    }
    const { label, keys } = toolOf(id);
    return (
      <button key={id} type="button" className={`${toolClass(id)}${pressed[id] ? " on" : ""}`} aria-label={label} aria-pressed={pressed[id]} title={keys ? `${label} (${keys})` : label} disabled={id === "cut" && !state.selected} onMouseDown={stay} onClick={acts[id]}>
        {TOOL_FACES[id]}
      </button>
    );
  };
  const fold = (
    <button type="button" className="toolbar-icon toolbar-fold" aria-label={toolbarOpen ? t("Hide the formatting bar") : t("Show the formatting bar")} title={toolbarOpen ? t("Hide the bar") : t("Show the bar")} aria-expanded={toolbarOpen} onMouseDown={stay} onClick={() => setAppearance({ toolbarOpen: !toolbarOpen })}>
      {toolbarOpen ? <ChevronUpIcon size={14} /> : <ChevronDownIcon size={14} />}
    </button>
  );
  return (
    <div className={toolbarOpen ? "editor-toolbar" : "editor-toolbar folded"} role="toolbar" aria-label={t("Formatting")}>
      {toolbarOpen && (
        <div className="toolbar-tools">
          {toolbar.main.map(tool)}
          {toolbar.main.length > 0 && toolbar.more.length > 0 && <span className="toolbar-divider" aria-hidden="true" />}
          {toolbar.more.map(tool)}
        </div>
      )}
      {fold}
    </div>
  );
}
