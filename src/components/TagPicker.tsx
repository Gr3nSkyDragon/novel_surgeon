import { t } from "../i18n";
import { useLayoutEffect, useRef, useState } from "react";
import { inkForPaper, type ColorTag } from "../model/types";
import { useDismiss } from "./useDismiss";

/**
 * A chapter's tag bubble. Clicking it shows every tag as a bubble of its own
 * color with its name on it, so the writer picks by color and name at once.
 * The choices float over the page, so a narrow column or a scrolling list
 * never cuts them off.
 */
export function TagPicker({
  tag,
  tags,
  onPick,
  onEditTags,
  label,
  variant = "splash",
}: {
  tag?: ColorTag;
  tags: ColorTag[];
  onPick: (tagId: string | null) => void;
  /** Opens the place where tags are named and colored. */
  onEditTags?: () => void;
  /** What the tag belongs to, for screen readers: a chapter's title. */
  label?: string;
  /** splash: the outline's wide bubble. chip: the small one beside a chapter title on the page. */
  variant?: "splash" | "chip";
}) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const wrap = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  useDismiss(open, () => setOpen(false), wrap);

  // Below the bubble, or above it when there is no room below; never past the window's sides.
  useLayoutEffect(() => {
    if (!open) return;
    const at = () => {
      const anchor = button.current?.getBoundingClientRect();
      const box = menu.current?.getBoundingClientRect();
      if (!anchor || !box) return;
      const below = anchor.bottom + 6;
      const top = below + box.height > window.innerHeight - 8 ? Math.max(8, anchor.top - 6 - box.height) : below;
      const left = Math.min(Math.max(8, anchor.left), window.innerWidth - box.width - 8);
      setPlace({ left, top });
    };
    at();
    // The bubble moves when the page scrolls under it: close rather than leave the choices behind.
    const close = () => setOpen(false);
    window.addEventListener("resize", at);
    document.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("resize", at);
      document.removeEventListener("scroll", close, true);
    };
  }, [open]);

  const pick = (tagId: string | null) => {
    onPick(tagId);
    setOpen(false);
    button.current?.focus();
  };

  return (
    <span className="tag-picker" ref={wrap}>
      <button
        ref={button}
        type="button"
        className={variant === "chip" ? (tag ? "tag-chip tag-bubble" : "tag-chip tag-bubble none") : "tag-splash tag-bubble"}
        style={variant === "chip" ? (tag ? { background: tag.hex } : undefined) : { background: tag?.hex ?? "transparent", color: tag ? inkForPaper(tag.hex) : "var(--muted)" }}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={t("Tag{x}: {name}. Click to change.", { x: label ? t(" for {label}", { label }) : "", name: tag?.name ?? t("none") })}
        title={t("{name}. Click to change the tag.", { name: tag?.name || t("No Tag") })}
        draggable={false}
        onClick={() => {
          setPlace(null);
          setOpen((value) => !value);
        }}
      >
        {tag?.name || (tag ? t("Tag") : t("No Tag"))}
      </button>
      {open && (
        <div
          ref={menu}
          className="tag-choices"
          role="group"
          aria-label={t("Choose a Tag")}
          style={place ? { left: place.left, top: place.top } : { visibility: "hidden" }}
          onKeyDown={(event) => {
            // Arrow keys move between the choices.
            if (!["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"].includes(event.key)) return;
            const items = [...(menu.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
            const at = items.indexOf(document.activeElement as HTMLButtonElement);
            const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1;
            items[(at + step + items.length) % items.length]?.focus();
            event.preventDefault();
          }}
        >
          <div className="tag-choice-grid">
            {tags.map((item) => (
              <button
                key={item.id}
                type="button"
                className={item.id === tag?.id ? "tag-choice on" : "tag-choice"}
                style={{ background: item.hex, color: inkForPaper(item.hex) }}
                aria-pressed={item.id === tag?.id}
                autoFocus={item.id === tag?.id}
                onClick={() => pick(item.id)}
              >
                {item.name || t("Tag")}
              </button>
            ))}
            <button type="button" className={!tag ? "tag-choice none on" : "tag-choice none"} aria-pressed={!tag} autoFocus={!tag} onClick={() => pick(null)}>
              {t("No Tag")}
            </button>
          </div>
          {onEditTags && (
            <button
              type="button"
              className="link-button small tag-choices-edit"
              onClick={() => {
                setOpen(false);
                onEditTags();
              }}
            >
              {tags.length ? t("Edit Tags") : t("Make a Tag")}
            </button>
          )}
        </div>
      )}
    </span>
  );
}
