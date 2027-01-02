import { t, tn } from "../i18n";
import { useRef, useState } from "react";
import { ENTRY_KINDS } from "../model/bible";
import { addType, entryTypes, relabeled, removeType, STARTER_TYPES, typeFile, typeFromText, updateType, type EntryType, type TypePlan, type WorldKind } from "../model/entryTypes";
import { readTemplateText } from "../state/fieldTemplates";
import { saveBlob, useStudio } from "../state/studio";
import { Dialog } from "./Dialog";
import { focusSoon } from "./focusSoon";
import { CloseIcon, PlusIcon } from "./Icons";

const KINDS = ENTRY_KINDS.filter((kind) => kind.id !== "character");

/** The writer's own types of entry, such as ships and gods: their names and their fields. */
export function EntryTypesDialog({ onClose }: { onClose: () => void }) {
  const studio = useStudio();
  const project = studio.project!;
  const picker = useRef<HTMLInputElement>(null);
  const types = entryTypes(project);
  const [open, setOpen] = useState<string | null>(types[0]?.id ?? null);
  const add = (plan: TypePlan) => {
    let id = "";
    studio.changeProject(
      (draft) => {
        const added = addType(draft, plan);
        id = added.id;
        return added.project;
      },
      { label: t("a type") },
    );
    setOpen(id);
    focusSoon(`[data-type-name="${id}"]`, { select: true });
  };
  const importFile = async (file: File) => {
    try {
      const { text, template } = await readTemplateText(file);
      if (!template.fields.length) return studio.notify(t("“{name}” has no headings or lines to make fields from.", { name: file.name }), { tone: "error" });
      add(typeFromText(text, template));
    } catch {
      studio.notify(t("Could not read “{name}”.", { name: file.name }), { tone: "error" });
    }
  };
  const starters = STARTER_TYPES.filter((plan) => !types.some((type) => type.name.toLowerCase() === plan.name.toLowerCase()));
  return (
    <Dialog title={t("Types")} className="entry-types" onClose={onClose}>
      {types.length > 0 && (
        <div className="entry-type-tabs" role="group" aria-label={t("Your Types")}>
          {types.map((type) => (
            <button key={type.id} type="button" className={type.id === open ? "map-tab on" : "map-tab"} aria-pressed={type.id === open} onClick={() => setOpen(type.id)}>
              {type.plural || t("Untitled")}
            </button>
          ))}
        </div>
      )}
      {types.filter((type) => type.id === open).map((type) => (
        <TypeFields key={type.id} type={type} onRemoved={() => setOpen(types.find((other) => other !== type)?.id ?? null)} />
      ))}
      <div className="row entry-type-add">
        <button type="button" className={types.length ? "ghost small" : "primary"} onClick={() => add({ name: t("New Type"), plural: t("New Types"), kind: "thing", fields: [] })}>
          <PlusIcon size={14} />{" "}{t("New Type")}
        </button>
        {starters.map((plan) => (
          <button key={plan.name} type="button" className="ghost small" title={plan.fields.join(", ")} onClick={() => add(plan)}>
            {plan.name}
          </button>
        ))}
        <button type="button" className="ghost small" title={t("A type someone shared, or any sheet with headings")} onClick={() => picker.current?.click()}>
          {t("Import")}
        </button>
        <input
          ref={picker}
          type="file"
          hidden
          accept=".md,.markdown,.txt,.docx"
          aria-label={t("Import a Type")}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void importFile(file);
          }}
        />
      </div>
    </Dialog>
  );
}

function TypeFields({ type, onRemoved }: { type: EntryType; onRemoved: () => void }) {
  const studio = useStudio();
  const set = (patch: Partial<Omit<EntryType, "id">>, key: string) => studio.changeProject((draft) => updateType(draft, type.id, patch), { label: t("a type"), coalesce: `type:${type.id}:${key}` });
  const used = (studio.project!.bible?.entries ?? []).filter((entry) => entry.type === type.id).length;
  return (
    <div className="entry-type">
      <div className="bible-entry-row">
        <label className="bible-field">
          <span>{t("Name")}</span>
          <input data-type-name={type.id} value={type.name} maxLength={120} onChange={(event) => set({ name: event.target.value, ...(type.plural === `${type.name}s` ? { plural: `${event.target.value}s` } : {}) }, "name")} />
        </label>
        <label className="bible-field">
          <span>{t("Plural")}</span>
          <input value={type.plural} maxLength={120} onChange={(event) => set({ plural: event.target.value }, "plural")} />
        </label>
        <label className="bible-field" title={t("Where it goes in the almanac and the glossary")}>
          <span>{t("A Kind Of")}</span>
          <select value={type.kind} onChange={(event) => set({ kind: event.target.value as WorldKind }, "kind")}>
            {KINDS.map((kind) => (
              <option key={kind.id} value={kind.id}>
                {kind.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="entry-type-fields" role="group" aria-label={t("Fields")}>
        {type.fields.map((field, index) => (
          <div key={field.id}>
            <input
              data-type-field={field.id}
              value={field.label}
              maxLength={80}
              aria-label={t("Field {index}", { index: index + 1 })}
              onChange={(event) => set({ fields: type.fields.map((item) => (item === field ? { ...item, label: event.target.value } : item)) }, field.id)}
            />
            <button type="button" className="ghost icon-button" aria-label={t("Remove {label}", { label: field.label })} title={t("Remove. What entries say in it moves to their own fields")} onClick={() => set({ fields: type.fields.filter((item) => item !== field) }, `remove:${field.id}`)}>
              <CloseIcon size={13} />
            </button>
          </div>
        ))}
        <button
          type="button"
          className="ghost small"
          onClick={() => {
            let label = t("New Field");
            for (let n = 2; type.fields.some((field) => field.label === label); n += 1) label = t("New Field {n}", { n });
            const fields = relabeled(type.fields, [...type.fields.map((field) => field.label), label]);
            set({ fields }, `add:${fields.length}`);
            focusSoon(`[data-type-field="${fields[fields.length - 1].id}"]`, { select: true });
          }}
        >
          <PlusIcon size={14} />{" "}{t("Add a Field")}
        </button>
      </div>
      <div className="row">
        <button type="button" className="ghost small" title={t("Saves it as a file others can import")} onClick={() => saveBlob(`${type.name.replace(/[\\/:*?"<>|]/g, "").trim() || t("Type")}.md`, new Blob([typeFile(type)], { type: "text/markdown" }))}>
          {t("Export")}
        </button>
        <button
          type="button"
          className="ghost small danger-text"
          title={used ? tn(used, "Its {tn}, with its fields", "Its {tn}, with their fields", { tn: tn(used, "entry stays", "{used} entries stay", { used }) }) : undefined}
          onClick={() => {
            studio.changeProject((draft) => removeType(draft, type.id), { label: t("a type") });
            studio.notify(t("Removed “{name}”", { name: type.name }), { action: { label: t("Undo"), run: studio.undo } });
            onRemoved();
          }}
        >
          {t("Remove")}
        </button>
      </div>
    </div>
  );
}
