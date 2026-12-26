"use client";
import { useEffect, useId, useRef, useState } from "react";
import { findStates, STATES, typedState } from "@/lib/states";

/** A state field to type in or pick from. It only ever hands back a real state, or "" while there isn't one. */
export default function StateSelect({ value, onChange, required, label, hideLabel }: { value: string; onChange: (code: string) => void; required?: boolean; label: string; hideLabel?: boolean }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  // What is being typed. Null means the field shows the picked state.
  const [typed, setTyped] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [moved, setMoved] = useState(false);
  const [room, setRoom] = useState(260);
  const text = typed ?? STATES[value] ?? "";
  const options = findStates(typed ?? "");
  const wrong = !!text.trim() && !value;

  useEffect(() => { input.current?.setCustomValidity(wrong ? "Pick a state from the list." : ""); }, [wrong]);
  useEffect(() => { if (open && active >= 0) (list.current?.children[active] as HTMLElement | undefined)?.scrollIntoView({ block: "nearest" }); }, [open, active]);

  // On a phone the keyboard covers half the screen: bring the field to the top and fit the list in what is left.
  useEffect(() => {
    const view = window.visualViewport;
    if (!open || !view) return;
    const phone = window.matchMedia("(pointer: coarse)").matches;
    const fit = () => {
      if (!input.current || !box.current) return;
      if (phone) box.current.scrollIntoView({ block: "start" });
      const left = view.offsetTop + view.height - input.current.getBoundingClientRect().bottom - 12;
      setRoom(Math.max(132, Math.min(300, left)));
    };
    fit();
    view.addEventListener("resize", fit);
    return () => view.removeEventListener("resize", fit);
  }, [open]);

  const show = () => { if (open) return; setOpen(true); setMoved(false); setActive(typed == null ? options.indexOf(value) : 0); };
  const pick = (code: string) => { onChange(code); setTyped(null); setOpen(false); };
  const leave = () => {
    setOpen(false);
    if (typed == null) return;
    const code = typedState(typed);
    if (code) pick(code); else if (!typed.trim()) setTyped(null);
  };

  return (
    <div className="combo" ref={box}>
      <label htmlFor={id} className={hideLabel ? "sr-only" : undefined}>{label}</label>
      <input
        ref={input} id={id} type="text" role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list"
        aria-activedescendant={open && options[active] ? `${id}-${options[active]}` : undefined}
        autoComplete="off" autoCorrect="off" autoCapitalize="words" spellCheck={false} placeholder={hideLabel ? "State" : "Type or pick a state"} required={required} maxLength={40}
        value={text}
        onFocus={(e) => { e.target.select(); show(); }}
        onClick={show}
        onBlur={leave}
        onChange={(e) => {
          const t = e.target.value;
          setTyped(t); setOpen(true); setMoved(false); setActive(t.trim() ? 0 : -1);
          onChange(typedState(t, true));
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!open) return show();
            if (!options.length) return;
            const step = e.key === "ArrowDown" ? 1 : -1;
            setMoved(true);
            setActive(active < 0 ? (step > 0 ? 0 : options.length - 1) : (active + step + options.length) % options.length);
          } else if (e.key === "Enter" && open && options[active]) { e.preventDefault(); pick(options[active]); }
          else if (e.key === "Tab" && open && moved && options[active]) pick(options[active]);
          else if (e.key === "Escape" && open) { e.preventDefault(); setOpen(false); }
        }}
      />
      {open && (
        <ul ref={list} id={`${id}-list`} role="listbox" aria-label="States" style={{ maxHeight: room }} onMouseDown={(e) => e.preventDefault()}>
          {options.map((code, i) => (
            <li key={code} id={`${id}-${code}`} role="option" aria-selected={code === value} className={i === active ? "on" : undefined}
              onClick={() => { pick(code); if (window.matchMedia("(pointer: coarse)").matches) input.current?.blur(); }}>
              {STATES[code]}<span className="small muted">{code}</span>
            </li>
          ))}
          {options.length === 0 && <li className="muted" role="presentation">No state matches</li>}
        </ul>
      )}
      <span className="sr-only" role="status">{open && typed ? `${options.length} ${options.length === 1 ? "state matches" : "states match"}` : ""}</span>
      {wrong && !open && <span className="small err-msg">Pick a state from the list.</span>}
    </div>
  );
}
