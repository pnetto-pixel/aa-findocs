
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronRight } from "lucide-react";

// The surrounding screens use an empty Set for "all". Distinguish "none"
// so excluding the final ticker cannot silently restore the entire list.
export const NO_FILTER_MATCH = Symbol("no filter matches");

export { groupTickers } from "./lib/groupTickers.js";

export function FilterPanel({ anchor, label, onClose, children }) {
  const ref = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;

  useLayoutEffect(() => {
    const panel = ref.current;
    if (!anchor || !panel) return;

    function place() {
      const rect = anchor.getBoundingClientRect();
      const width = Math.min(282, window.innerWidth - 16);
      const below = window.innerHeight - rect.bottom - 8;
      const above = rect.top - 8;
      const flip = below < 260 && above > below;
      panel.style.width = width + "px";
      panel.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)) + "px";
      panel.style.maxHeight = Math.min(380, Math.max(100, flip ? above : below)) + "px";
      panel.style.top = flip ? "auto" : Math.max(8, rect.bottom + 4) + "px";
      panel.style.bottom = flip ? window.innerHeight - rect.top + 4 + "px" : "auto";
    }

    place();
    panel.focus({ preventScroll: true });
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [anchor]);

  useEffect(() => {
    function outside(event) {
      if (!ref.current?.contains(event.target) && !anchor?.contains(event.target)) close.current();
    }
    function escape(event) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      close.current();
      anchor?.focus();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [anchor]);

  if (!anchor) return null;
  return createPortal(
    <div className="filter-panel" ref={ref} role="dialog" aria-label={label} tabIndex={-1}
      onClick={event => event.stopPropagation()}>
      {children}
    </div>,
    document.body,
  );
}

export function FilterOptions({ options, groups, fullOptions, selected, onChange, optionLabel = value => value,
  emptyMeansAll = true, disabled }) {
  const all = fullOptions ?? options ?? groups.flatMap(([, values]) => values);
  const [expanded, setExpanded] = useState(new Set());
  const checked = value => (emptyMeansAll && selected.size === 0) || selected.has(value);

  function toggle(values) {
    const next = new Set(emptyMeansAll && selected.size === 0 ? all : selected);
    next.delete(NO_FILTER_MATCH);
    const remove = values.every(checked);
    for (const value of values) {
      if (remove) next.delete(value);
      else next.add(value);
    }
    if (emptyMeansAll && next.size === 0) next.add(NO_FILTER_MATCH);
    else if (emptyMeansAll && all.every(value => next.has(value))) next.clear();
    onChange(next);
  }

  function option(value) {
    return <label className="filter-option" key={value}>
      <input type="checkbox" checked={checked(value)} onChange={() => toggle([value])} />
      {optionLabel(value)}
    </label>;
  }

  return <fieldset className="filter-options" disabled={disabled} aria-label="Options">
    <div className="filter-actions">
      <button type="button" onClick={() => onChange(new Set(emptyMeansAll ? [] : all))}>Select all</button>
      <button type="button" onClick={() => onChange(new Set(emptyMeansAll ? [NO_FILTER_MATCH] : []))}>Clear all</button>
    </div>
    {(groups ? !groups.length : !options.length) && <p className="filter-empty">No options</p>}
    {groups ? groups.map(([name, values]) => {
      const open = expanded.has(name);
      const count = values.filter(checked).length;
      return <div className="filter-group" key={name}>
        <div className="filter-group-header">
          <input type="checkbox" aria-label={"All tickers in " + name} checked={count === values.length}
            ref={input => { if (input) input.indeterminate = count > 0 && count < values.length; }}
            onChange={() => toggle(values)} />
          <button type="button" aria-expanded={open} onClick={() => {
            const next = new Set(expanded);
            if (open) next.delete(name);
            else next.add(name);
            setExpanded(next);
          }}>
            <span>{name}</span><span className="filter-count">{count}/{values.length}</span>
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        </div>
        {open && <div className="filter-group-tickers">{values.map(option)}</div>}
      </div>;
    }) : options.map(option)}
  </fieldset>;
}

export function FilterButton({ children, label, active, open, buttonRef, onClick, className = "", ...props }) {
  return <button type="button" ref={buttonRef} onClick={onClick} className={"filter-trigger " + className} data-active={active || undefined}
    aria-expanded={open} aria-haspopup="dialog" aria-label={label} {...props}>
    <span>{children}</span><ChevronDown size={13} aria-hidden="true" />
  </button>;
}

export function MultiFilter({ label, options, groups, selected, onChange, apply = false, ...props }) {
  const anchor = useRef(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(selected);
  const dismiss = () => setOpen(false);
  const count = selected.has(NO_FILTER_MATCH) ? 0 : selected.size;

  return <>
    <FilterButton label={label} active={selected.size > 0} open={open} buttonRef={anchor} {...props}
      onClick={event => { event.stopPropagation(); setDraft(selected); setOpen(!open); }}>
      {label}{selected.size > 0 && <span className="filter-count"> {count}</span>}
    </FilterButton>
    {open && <FilterPanel anchor={anchor.current} label={label + " filter"} onClose={dismiss}>
      <FilterOptions options={options} groups={groups} selected={apply ? draft : selected}
        onChange={apply ? setDraft : onChange} />
      <button type="button" className="filter-done" onClick={() => {
        if (apply) onChange(draft);
        dismiss();
        anchor.current?.focus();
      }}>{apply ? "Apply filters" : "Done"}</button>
    </FilterPanel>}
  </>;
}

export function SingleFilter({ label, options, value, onChange, defaultValue }) {
  const anchor = useRef(null);
  const [open, setOpen] = useState(false);
  const active = value !== defaultValue;
  const dismiss = () => setOpen(false);

  return <>
    <FilterButton label={label} active={active} open={open} buttonRef={anchor} onClick={() => setOpen(!open)}>
      {label}
      {active && <span className="filter-count"> · {options.find(([key]) => key === value)?.[1]}</span>}
    </FilterButton>
    {open && <FilterPanel anchor={anchor.current} label={label + " filter"} onClose={dismiss}>
      <div className="filter-choices">
        {options.map(([key, name]) => <button type="button" aria-pressed={key === value} key={key} onClick={() => {
          onChange(key);
          dismiss();
          anchor.current?.focus();
        }}>{name}</button>)}
      </div>
    </FilterPanel>}
  </>;
}

export function SortFilterPanel({ anchor, label, onClose, sortDir, onSort, children }) {
  return <FilterPanel anchor={anchor} label={label} onClose={onClose}>
    <div className="filter-section-label">Sort</div>
    <div className="filter-choices filter-sort">
      <button type="button" aria-pressed={sortDir === "asc"} onClick={() => onSort("asc")}>↑ Asc</button>
      <button type="button" aria-pressed={sortDir === "desc"} onClick={() => onSort("desc")}>↓ Desc</button>
    </div>
    {children && <div className="filter-sort-options">{children}</div>}
  </FilterPanel>;
}
