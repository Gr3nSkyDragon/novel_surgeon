import { t, tx } from "../i18n";
import { createContext, useCallback, useContext, useRef, useState, type FocusEvent, type PointerEvent, type ReactNode } from "react";

/* One floating tooltip for every chart on the page. Tooltips only repeat
   what labels and tables already show, so nothing is hidden behind hover. */

type TipApi = { show: (event: { clientX: number; clientY: number }, content: ReactNode) => void; hide: () => void };
const TipContext = createContext<TipApi>({ show: () => undefined, hide: () => undefined });

export function TooltipLayer({ children }: { children: ReactNode }) {
  const [tip, setTip] = useState<{ x: number; y: number; content: ReactNode } | null>(null);
  const api = useRef<TipApi>({
    show: (event, content) => setTip({ x: event.clientX, y: event.clientY, content }),
    hide: () => setTip(null),
  });
  return (
    <TipContext.Provider value={api.current}>
      {children}
      {tip && (
        <div className="chart-tip" role="tooltip" style={{ left: tip.x + 14, top: tip.y + 14 }}>
          {tip.content}
        </div>
      )}
    </TipContext.Provider>
  );
}

function useTip(): TipApi {
  return useContext(TipContext);
}

/** Tooltip handlers for a mark: pointer and keyboard focus show the same thing. */
function useMarkTip(content: () => ReactNode) {
  const tip = useTip();
  const onMove = useCallback((event: PointerEvent) => tip.show(event, content()), [tip, content]);
  const onFocus = useCallback(
    (event: FocusEvent<HTMLElement | SVGElement>) => {
      const rect = event.currentTarget.getBoundingClientRect();
      tip.show({ clientX: rect.right, clientY: rect.top }, content());
    },
    [tip, content],
  );
  return { onPointerMove: onMove, onPointerLeave: tip.hide, onFocus, onBlur: tip.hide };
}

/* ------------------------------------------------------------------ */

export type BarRow = { key: string; label: ReactNode; value: number; color?: string; note?: string };

/** Ranked horizontal bars on one baseline: the way to compare parts exactly. */
export function BarList({
  rows,
  format = (value) => value.toLocaleString(),
  onSelect,
  max,
  unit,
}: {
  rows: BarRow[];
  format?: (value: number) => string;
  onSelect?: (row: BarRow) => void;
  max?: number;
  unit?: string;
}) {
  const top = max ?? Math.max(1, ...rows.map((row) => row.value));
  return (
    <div className="bar-list" role="list">
      {rows.map((row) => (
        <Bar key={row.key} row={row} width={(row.value / top) * 100} format={format} onSelect={onSelect} unit={unit} />
      ))}
    </div>
  );
}

function Bar({
  row,
  width,
  format,
  onSelect,
  unit,
}: {
  row: BarRow;
  width: number;
  format: (value: number) => string;
  onSelect?: (row: BarRow) => void;
  unit?: string;
}) {
  const handlers = useMarkTip(
    useCallback(
      () => (
        <>
          <strong>{row.label}</strong>
          <span>
            {format(row.value)}
            {unit ? ` ${unit}` : ""}
          </span>
          {row.note && <span className="muted">{row.note}</span>}
        </>
      ),
      [row, format, unit],
    ),
  );
  const content = (
    <>
      <span className="bar-label">{row.label}</span>
      <span className="bar-track">
        <span className="bar-fill" style={{ width: `${Math.max(width, row.value > 0 ? 1.5 : 0)}%`, background: row.color }} />
      </span>
      <span className="bar-value">{format(row.value)}</span>
    </>
  );
  return onSelect ? (
    <button type="button" role="listitem" className="bar-row" onClick={() => onSelect(row)} {...handlers}>
      {content}
    </button>
  ) : (
    <div role="listitem" className="bar-row" tabIndex={0} {...handlers}>
      {content}
    </div>
  );
}

/* ------------------------------------------------------------------ */

export type ColumnItem = { key: string; label: string; value: number; color?: string; detail?: string };

/** A shaded reference range behind the columns (for example "the middle half of your chapters"). */
export type ColumnBand = { from: number; to: number; label: string; tone: "book" | "genre" };

/** A line across the columns, such as a turning point. `at` counts in columns from the left: 2.5 is halfway through the third. */
export type ColumnMark = { key: string; label: string; at: number; title: string; /** The writer put it here, so it is drawn solid. */ pinned?: boolean };

/** Vertical columns from one baseline (histograms, words per chapter). */
export function Columns({
  items,
  format = (value) => value.toLocaleString(),
  height = 170,
  onSelect,
  labelEvery,
  caption,
  bands = [],
  marks = [],
}: {
  items: ColumnItem[];
  format?: (value: number) => string;
  height?: number;
  onSelect?: (item: ColumnItem) => void;
  labelEvery?: number;
  caption?: string;
  bands?: ColumnBand[];
  marks?: ColumnMark[];
}) {
  const top = Math.max(1, ...items.map((item) => item.value), ...bands.map((band) => band.to));
  const maxIndex = items.findIndex((item) => item.value === top);
  const every = labelEvery ?? Math.max(1, Math.ceil(items.length / 14));
  const ticks = niceTicks(top);
  return (
    <figure className={marks.length ? "columns marked" : "columns"} aria-label={caption}>
      <div className="columns-plot" style={{ height }}>
        {ticks.map((tick) => (
          <div key={tick} className="grid-line" style={{ bottom: `${(tick / ticks[ticks.length - 1]) * 100}%` }}>
            <span>{shortNumber(tick)}</span>
          </div>
        ))}
        {bands.map((band) => (
          <div
            key={band.label}
            className={`column-band ${band.tone}`}
            style={{ bottom: `${(band.from / ticks[ticks.length - 1]) * 100}%`, height: `${((band.to - band.from) / ticks[ticks.length - 1]) * 100}%` }}
            title={band.label}
          >
            <span>{band.label}</span>
          </div>
        ))}
        {marks.map((mark, index) => (
          <div key={mark.key} className={["column-mark", index % 2 ? "low" : "", mark.pinned ? "pinned" : "", mark.at / items.length > 0.85 ? "left" : ""].filter(Boolean).join(" ")} style={{ left: `calc(0.3rem + (100% - 0.6rem) * ${mark.at / items.length})` }}>
            <span title={mark.title}>{mark.label}</span>
          </div>
        ))}
        <div className="columns-bars">
          {items.map((item, index) => (
            <Column
              key={item.key}
              item={item}
              height={(item.value / ticks[ticks.length - 1]) * 100}
              showValue={index === maxIndex}
              format={format}
              onSelect={onSelect}
            />
          ))}
        </div>
      </div>
      <div className="columns-axis">
        {items.map((item, index) => (
          <span key={item.key} title={item.label}>
            {index % every === 0 ? item.label : ""}
          </span>
        ))}
      </div>
      {caption && <figcaption className="muted small">{caption}</figcaption>}
    </figure>
  );
}

function Column({
  item,
  height,
  showValue,
  format,
  onSelect,
}: {
  item: ColumnItem;
  height: number;
  showValue: boolean;
  format: (value: number) => string;
  onSelect?: (item: ColumnItem) => void;
}) {
  const handlers = useMarkTip(
    useCallback(
      () => (
        <>
          <strong>{item.label}</strong>
          <span>{format(item.value)}</span>
          {item.detail && <span className="muted">{item.detail}</span>}
        </>
      ),
      [item, format],
    ),
  );
  const inner = (
    <>
      {showValue && <span className="column-value">{format(item.value)}</span>}
      <span className="column-fill" style={{ height: `${height}%`, background: item.color }} />
    </>
  );
  return onSelect ? (
    <button type="button" className="column" aria-label={`${item.label}: ${format(item.value)}`} onClick={() => onSelect(item)} {...handlers}>
      {inner}
    </button>
  ) : (
    <div className="column" role="img" aria-label={`${item.label}: ${format(item.value)}`} tabIndex={0} {...handlers}>
      {inner}
    </div>
  );
}

/* ------------------------------------------------------------------ */

export type Slice = { key: string; label: string; value: number; color: string };

/** Pie (drawn as a donut) for a quick look at how a whole splits. Up to six slices plus Other. */
export function Donut({ slices, size = 190, centerLabel, centerValue }: { slices: Slice[]; size?: number; centerLabel?: string; centerValue?: string }) {
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  const radius = size / 2;
  const inner = radius * 0.58;
  const gap = slices.filter((slice) => slice.value > 0).length > 1 ? 0.025 : 0;
  let angle = -Math.PI / 2;
  return (
    <svg className="donut" width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={centerLabel}>
      {total === 0 && <circle cx={radius} cy={radius} r={(radius + inner) / 2} fill="none" stroke="var(--line)" strokeWidth={radius - inner} />}
      {slices.map((slice) => {
        if (slice.value <= 0 || total === 0) return null;
        const sweep = (slice.value / total) * Math.PI * 2;
        const start = angle + gap / 2;
        const end = angle + sweep - gap / 2;
        angle += sweep;
        return <DonutSlice key={slice.key} slice={slice} total={total} radius={radius} inner={inner} start={start} end={Math.max(start + 0.001, end)} />;
      })}
      {centerValue && (
        <text x={radius} y={radius - 2} textAnchor="middle" className="donut-value">
          {centerValue}
        </text>
      )}
      {centerLabel && (
        <text x={radius} y={radius + 16} textAnchor="middle" className="donut-label">
          {centerLabel}
        </text>
      )}
    </svg>
  );
}

function DonutSlice({ slice, total, radius, inner, start, end }: { slice: Slice; total: number; radius: number; inner: number; start: number; end: number }) {
  const handlers = useMarkTip(
    useCallback(
      () => (
        <>
          <strong>{slice.label}</strong>
          <span>
            {tx("{value} words · {round}%", { value: slice.value.toLocaleString(), round: Math.round((slice.value / total) * 100) })}
          </span>
        </>
      ),
      [slice, total],
    ),
  );
  const full = end - start >= Math.PI * 2 - 0.01;
  const point = (r: number, a: number) => `${radius + r * Math.cos(a)},${radius + r * Math.sin(a)}`;
  const large = end - start > Math.PI ? 1 : 0;
  const d = full
    ? `M${point(radius, 0)} A${radius},${radius} 0 1 1 ${point(radius, Math.PI)} A${radius},${radius} 0 1 1 ${point(radius, 0)} M${point(inner, 0)} A${inner},${inner} 0 1 0 ${point(inner, Math.PI)} A${inner},${inner} 0 1 0 ${point(inner, 0)} Z`
    : `M${point(radius, start)} A${radius},${radius} 0 ${large} 1 ${point(radius, end)} L${point(inner, end)} A${inner},${inner} 0 ${large} 0 ${point(inner, start)} Z`;
  return <path d={d} fill={slice.color} fillRule="evenodd" className="donut-slice" tabIndex={0} aria-label={t("{label}: {value} words", { label: slice.label, value: slice.value })} {...handlers} />;
}

/* ------------------------------------------------------------------ */

const SPARK_BARS = 20;

export type Line = { key: string; label: string; color: string; /** One to a label. Null where there is nothing yet. */ values: (number | null)[] };

const LINES_W = 640;
const LINES_H = 200;

/** Values that hold until they change, a stepped line for each, with what every line is at under the pointer. */
export function StepLines({ lines, labels, caption }: { lines: Line[]; labels: string[]; caption: string }) {
  const tip = useTip();
  const [at, setAt] = useState<number | null>(null);
  const all = lines.flatMap((line) => line.values.filter((value): value is number => value !== null));
  const ticks = niceTicks(Math.max(1, ...all));
  const top = ticks[ticks.length - 1];
  const low = Math.min(0, ...all);
  const wide = LINES_W / labels.length;
  const y = (value: number) => LINES_H - ((value - low) / (top - low)) * LINES_H;
  const path = (values: (number | null)[]) => {
    let down = false;
    return values.map((value, index) => {
      if (value === null) return (down = false) || "";
      const go = `${down ? "L" : "M"}${index * wide},${y(value)}H${(index + 1) * wide}`;
      down = true;
      return go;
    }).join("");
  };
  const tell = (index: number, place: { clientX: number; clientY: number }) => {
    setAt(index);
    tip.show(
      place,
      <>
        <strong>{labels[index]}</strong>
        {lines.map((line) => (
          <span key={line.key}>
            <i className="legend-swatch" style={{ background: line.color }} /> {line.label}: {line.values[index]?.toLocaleString() ?? "—"}
          </span>
        ))}
      </>,
    );
  };
  const leave = () => {
    setAt(null);
    tip.hide();
  };
  return (
    <figure className="step-lines" aria-label={caption}>
      <div className="step-lines-plot">
        {ticks.map((tick) => (
          <div key={tick} className="grid-line" style={{ bottom: `${((tick - low) / (top - low)) * 100}%` }}>
            <span>{shortNumber(tick)}</span>
          </div>
        ))}
        <svg
          viewBox={`0 0 ${LINES_W} ${LINES_H}`}
          preserveAspectRatio="none"
          tabIndex={0}
          role="img"
          aria-label={t("{caption}. Left and right arrows go through the chapters.", { caption })}
          onPointerMove={(event) => {
            const box = event.currentTarget.getBoundingClientRect();
            tell(Math.max(0, Math.min(labels.length - 1, Math.floor(((event.clientX - box.left) / box.width) * labels.length))), event);
          }}
          onPointerLeave={leave}
          onBlur={leave}
          onKeyDown={(event) => {
            const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
            if (!step) return;
            event.preventDefault();
            const next = Math.max(0, Math.min(labels.length - 1, (at ?? (step > 0 ? -1 : labels.length)) + step));
            const box = event.currentTarget.getBoundingClientRect();
            tell(next, { clientX: box.left + ((next + 0.5) / labels.length) * box.width, clientY: box.top + 20 });
          }}
        >
          {at !== null && <rect className="step-lines-at" x={at * wide} width={wide} y={0} height={LINES_H} />}
          {lines.map((line) => (
            <path key={line.key} d={path(line.values)} fill="none" stroke={line.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
      </div>
      <div className="step-lines-ends muted small">
        <span>{labels[0]}</span>
        {labels.length > 1 && <span>{labels[labels.length - 1]}</span>}
      </div>
      {lines.length > 1 && (
        <div className="step-lines-key small">
          {lines.map((line) => (
            <span key={line.key}>
              <i className="legend-swatch" style={{ background: line.color }} /> {line.label}
            </span>
          ))}
        </div>
      )}
    </figure>
  );
}

/** Tiny per-chapter bars used inside table rows. */
export function Spark({ values, labels, color }: { values: number[]; labels?: string[]; color?: string }) {
  const tip = useTip();
  // A long book's chapters share bars, a few to each, so the row keeps its width.
  const each = Math.ceil(values.length / SPARK_BARS);
  const bars = Array.from({ length: Math.ceil(values.length / each) || 0 }, (_, index) => {
    const part = values.slice(index * each, (index + 1) * each);
    const sum = part.reduce((total, value) => total + value, 0);
    // Drawn as an average: the last bar can hold fewer chapters.
    return { sum, height: sum / part.length };
  });
  const top = Math.max(1, ...bars.map((bar) => bar.height));
  const nameOf = (index: number) => labels?.[index] ?? t("Chapter {index}", { index: index + 1 });
  const barName = (index: number) => {
    const last = Math.min(values.length, (index + 1) * each) - 1;
    return last > index * each ? t("{nameOf} to {nameOf2}", { nameOf: nameOf(index * each), nameOf2: nameOf(last) }) : nameOf(last);
  };
  return (
    <span className="spark" aria-hidden="true">
      {bars.map(({ sum, height }, index) => (
        <span
          key={index}
          className="spark-bar"
          style={{ height: `${Math.max(sum > 0 ? 12 : 0, (height / top) * 100)}%`, background: color }}
          onPointerMove={(event) => tip.show(event, <><strong>{barName(index)}</strong><span>{sum}</span></>)}
          onPointerLeave={tip.hide}
        />
      ))}
    </span>
  );
}

/** A rate against a typical rate: fill to the value, dashed tick at "typical". */
export function Meter({ value, typical, max, label }: { value: number; typical?: number; max?: number; label?: string }) {
  const top = max ?? Math.max(value, (typical ?? 0) * 2, 0.0001);
  const over = typical !== undefined && value > typical * 1.5;
  return (
    <span className="meter" role="img" aria-label={label ?? `${value}${typical !== undefined ? ` (typical ${typical})` : ""}`}>
      <span className={over ? "meter-fill over" : "meter-fill"} style={{ width: `${Math.min(100, (value / top) * 100)}%` }} />
      {typical !== undefined && <span className="meter-typical" style={{ left: `${Math.min(100, (typical / top) * 100)}%` }} />}
    </span>
  );
}

/* ------------------------------------------------------------------ */

function niceTicks(max: number): number[] {
  const rough = max / 3;
  const power = 10 ** Math.floor(Math.log10(rough || 1));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((candidate) => candidate >= rough) ?? power * 10;
  const ticks: number[] = [];
  for (let value = step; value < max + step; value += step) ticks.push(value);
  return ticks.slice(0, 5);
}

export function shortNumber(value: number): string {
  if (value >= 10000) return `${Math.round(value / 1000)}K`;
  if (value >= 1000) return `${(value / 1000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(Math.round(value * 10) / 10);
}
