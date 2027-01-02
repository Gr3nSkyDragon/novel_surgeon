import type { ReactNode, HTMLAttributes } from "react";
import { boxClass, tableOf } from "../model/book";
import { tableAt, type Cell, type ProseBlock } from "../model/markdown";

/** A table to read, drawn where its first cell is. The rest of its cells are in it, so they show nothing of their own. */
export function ProseTable({ blocks, index, children, cellProps }: { blocks: ProseBlock[]; index: number; children: (cell: Cell, index: number) => ReactNode; cellProps?: (index: number) => HTMLAttributes<HTMLElement> & { "data-block"?: number } }) {
  const rows = tableAt(blocks, index);
  const whole = tableOf(blocks, index);
  if (!rows || !whole) return null;
  return (
    <div className={whole.box ? `table ${boxClass({ type: whole.box, start: whole.start, end: whole.end })}` : "table"}>
      <table>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]}>
              {row.map((at) => {
                const cell = blocks[at] as Cell;
                const Tag = cell.head ? "th" : "td";
                return (
                  <Tag key={at} data-align={cell.align} {...cellProps?.(at)}>
                    {children(cell, at)}
                  </Tag>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
