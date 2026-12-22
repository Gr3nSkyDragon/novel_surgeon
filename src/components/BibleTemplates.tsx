import { useState } from "react";
import { addFields, BUILT_IN_TEMPLATES, type Entry } from "../model/bible";
import type { Project } from "../model/types";

type Change = (recipe: (draft: Project) => Project, label: string, coalesce?: string) => void;

/** "Add fields from a template": the built-in sets of fields (more in step 4 of docs/story-bible-plan.md). */
export function TemplateMenu({ entry, change }: { entry: Entry; project: Project; change: Change }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="popover-wrap">
      <button type="button" className="ghost small" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        Add fields from a template…
      </button>
      {open && (
        <div className="popover-menu bible-template-menu" role="menu" onMouseLeave={() => setOpen(false)}>
          {BUILT_IN_TEMPLATES.map((template) => (
            <button
              key={template.id}
              type="button"
              role="menuitem"
              title={template.fields.join(", ")}
              onClick={() => {
                setOpen(false);
                change((draft) => addFields(draft, entry.id, template.fields), `the “${template.name}” fields`);
              }}
            >
              {template.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
