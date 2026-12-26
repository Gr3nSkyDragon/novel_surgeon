export type TabGroup<T extends string> = { label: string; tabs: { id: T; label: string; count?: number }[] };

/** The tab each group was last on, so that going back to a group goes back to where it was. */
const lastIn = new Map<string, string>();

/** More tabs than fit on one line, in groups: the groups first, and under them the tabs of the one that is open. */
export function GroupedTabs<T extends string>({ label, groups, value, onChange }: { label: string; groups: TabGroup<T>[]; value: T; onChange: (tab: T) => void }) {
  const holds = (group: TabGroup<T>, tab: string | undefined) => group.tabs.some((item) => item.id === tab);
  const open = groups.find((group) => holds(group, value)) ?? groups[0];
  const keyOf = (group: TabGroup<T>) => `${label}:${group.label}`;
  lastIn.set(keyOf(open), value);
  const enter = (group: TabGroup<T>) => {
    if (group === open) return;
    const last = lastIn.get(keyOf(group));
    onChange(holds(group, last) ? (last as T) : group.tabs[0].id);
  };
  const tab = (key: string, name: string, on: boolean, run: () => void, count = 0, top = false) => (
    <button key={key} data-tab={top ? undefined : key} data-tab-group={top ? key : undefined} type="button" role="tab" aria-selected={on} className={on ? "tab active" : "tab"} onClick={run}>
      {name}
      {count > 0 && <span className="count">{count}</span>}
    </button>
  );
  return (
    <div className="grouped-tabs">
      <div className="tabs" role="tablist" aria-label={label}>
        {groups.map((group) => tab(group.label, group.label, group === open, () => enter(group), group.tabs.length === 1 ? group.tabs[0].count : 0, true))}
      </div>
      {open.tabs.length > 1 && (
        <div className="tabs sub" role="tablist" aria-label={open.label}>
          {open.tabs.map((item) => tab(item.id, item.label, item.id === value, () => onChange(item.id), item.count))}
        </div>
      )}
    </div>
  );
}
