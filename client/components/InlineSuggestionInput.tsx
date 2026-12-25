import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Input } from "@/components/ui/input";

type Suggestion = { value: string; label?: string; searchText?: string };

type Props = {
  value: string;
  label: string;
  suggestions: Suggestion[];
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  required?: boolean;
};

export function InlineSuggestionInput({ value, label, suggestions, onChange, placeholder, className = "", required }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const searchText = value.trim().toLowerCase();
  const filteredSuggestions = searchText
    ? suggestions.filter((suggestion) => `${suggestion.value} ${suggestion.label || ""} ${suggestion.searchText || ""}`.toLowerCase().includes(searchText))
    : suggestions;

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);

  return <div ref={rootRef} className={`relative min-w-0 ${className}`}>
    <div className="relative">
      <Input
        ref={inputRef}
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        className="h-10 rounded-lg bg-white pr-10 text-sm font-normal"
        value={value}
        onChange={(event) => { onChange(event.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
          if (event.key === "ArrowDown") setOpen(true);
        }}
        placeholder={placeholder}
        required={required}
      />
      <button
        type="button"
        aria-label={`Show ${label.toLowerCase()} suggestions`}
        aria-expanded={open}
        aria-controls={listId}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => { setOpen(true); inputRef.current?.focus(); }}
        className="absolute inset-y-1 right-1 flex w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800"
      >
        <ChevronDown className="h-4 w-4" />
      </button>
    </div>
    {open && <div id={listId} role="listbox" aria-label={`${label} suggestions`} className="absolute left-0 right-0 top-full z-50 mt-1 max-h-56 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
      {filteredSuggestions.length ? filteredSuggestions.map((suggestion) => <button
        key={`${suggestion.value}:${suggestion.label || ""}`}
        type="button"
        role="option"
        aria-selected={value === suggestion.value}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          onChange(suggestion.value);
          setOpen(false);
          inputRef.current?.focus();
        }}
        className="block w-full rounded-md px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100 focus:bg-slate-100 focus:outline-none"
      >{suggestion.label || suggestion.value}</button>) : <p className="px-3 py-2 text-sm text-slate-500">No matching options</p>}
    </div>}
  </div>;
}
