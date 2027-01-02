import { t } from "../i18n";
import { useRef, useState } from "react";
import { addFields, BUILT_IN_TEMPLATES, type Entry, type FieldTemplate } from "../model/bible";
import type { Project } from "../model/types";
import { forgetTemplate, keepTemplate, readTemplateFile, useFieldTemplates } from "../state/fieldTemplates";
import { useStudio } from "../state/studio";
import { CloseIcon } from "./Icons";

type Change = (recipe: (draft: Project) => Project, label: string, coalesce?: string) => void;

/**
 * "Add fields from a template": the built-in sets of fields, the writer's own
 * (kept for every book on this computer), importing one from a file, and
 * keeping this entry's own fields as one.
 */
export function TemplateMenu({ entry, change }: { entry: Entry; project: Project; change: Change }) {
  const studio = useStudio();
  const [open, setOpen] = useState(false);
  const own = useFieldTemplates();
  const picker = useRef<HTMLInputElement>(null);

  const use = (template: Pick<FieldTemplate, "name" | "fields">) => {
    setOpen(false);
    change((draft) => addFields(draft, entry.id, template.fields), t("the “{name}” fields", { name: template.name }));
  };
  const importFile = async (file: File) => {
    try {
      const template = await readTemplateFile(file);
      if (!template.fields.length) {
        studio.notify(t("“{name}” has no headings or lines to make fields from.", { name: file.name }), { tone: "error" });
        return;
      }
      const kept = keepTemplate(template);
      use(kept);
      studio.notify(t("Added the fields from “{name}”, and kept it for every book", { name: kept.name }));
    } catch {
      studio.notify(t("Could not read “{name}”.", { name: file.name }), { tone: "error" });
    }
  };
  const keepOwn = () => {
    setOpen(false);
    const name = t("{name}’s fields", { name: entry.name.trim() || t("Untitled") });
    keepTemplate({ name, fields: entry.extra.map((field) => field.label.trim()).filter(Boolean) });
    studio.notify(t("Kept “{name}” as a template for every book", { name }));
  };

  return (
    <div className="popover-wrap">
      <button type="button" className="ghost small" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        {t("Add fields from a template")}
      </button>
      <input
        ref={picker}
        type="file"
        hidden
        accept=".md,.markdown,.txt,.docx"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void importFile(file);
        }}
      />
      {open && (
        <div className="popover-menu bible-template-menu" role="menu" onMouseLeave={() => setOpen(false)}>
          {BUILT_IN_TEMPLATES.map((template) => (
            <button key={template.id} type="button" role="menuitem" title={template.fields.join(", ")} onClick={() => use(template)}>
              {template.name}
            </button>
          ))}
          {own.length > 0 && <div className="menu-label">{t("Yours")}</div>}
          {own.map((template) => (
            <div key={template.id} className="bible-template-own">
              <button type="button" role="menuitem" title={template.fields.join(", ")} onClick={() => use(template)}>
                {template.name}
              </button>
              <button type="button" className="ghost icon-button" aria-label={t("Forget {name}", { name: template.name })} title={t("Forget this template. Added fields stay")} onClick={() => forgetTemplate(template.id)}>
                <CloseIcon size={12} />
              </button>
            </div>
          ))}
          <div className="menu-rule" />
          <button
            type="button"
            role="menuitem"
            title={t("A Markdown, text, or Word sheet. Its headings or lines become fields")}
            onClick={() => {
              setOpen(false);
              picker.current?.click();
            }}
          >
            {t("Import from a file")}
          </button>
          {entry.extra.length > 0 && (
            <button type="button" role="menuitem" title={t("Reuse these fields in every book")} onClick={keepOwn}>
              {t("Keep these fields as a template")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
