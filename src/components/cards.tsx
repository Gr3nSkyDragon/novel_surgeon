import type { ReactNode } from "react";

/* Building blocks shared by the Insights tabs. */

export function Card({ title, subtitle, children, wide, action }: { title: string; subtitle?: ReactNode; children: ReactNode; wide?: boolean; action?: ReactNode }) {
  return (
    <section className={wide ? "card wide" : "card"}>
      <header className="card-head">
        <div>
          <h3>{title}</h3>
          {subtitle && <p className="muted small">{subtitle}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

export function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="tile">
      <span className="tile-label">{label}</span>
      <strong className="tile-value">{value}</strong>
      {note && <span className="muted small">{note}</span>}
    </div>
  );
}
