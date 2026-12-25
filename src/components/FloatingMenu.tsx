import { useLayoutEffect, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

/** A menu at the pointer, moved up or left where the window would cut it off. */
export function FloatingMenu({ at, box, children }: { at: { x: number; y: number }; box: RefObject<HTMLDivElement | null>; children: ReactNode }) {
  useLayoutEffect(() => {
    const menu = box.current;
    if (!menu) return;
    menu.style.left = `${Math.max(8, Math.min(at.x, window.innerWidth - menu.offsetWidth - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(at.y, window.innerHeight - menu.offsetHeight - 8))}px`;
  }, [at.x, at.y, box]);
  return createPortal(
    <div ref={box} className="popover-menu book-menu-float" role="menu" style={{ top: at.y, left: at.x }}>
      {children}
    </div>,
    document.body,
  );
}
