"use client";

import { useSearchParams } from "next/navigation";

/** Formular GET simplu către /cautare/ — merge și fără JavaScript. */
export function SearchBox({
  size = "md",
  placeholder = "Caută produse, branduri, ingrediente",
  autoFocus,
}: {
  size?: "md" | "xl";
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const q = useSearchParams().get("q") ?? "";
  const xl = size === "xl";
  return (
    <form action="/cautare/" role="search" className="relative w-full">
      <label htmlFor={`q-${size}`} className="sr-only">
        Caută în magazin
      </label>
      <input
        id={`q-${size}`}
        name="q"
        type="search"
        defaultValue={q}
        placeholder={placeholder}
        autoFocus={autoFocus}
        autoComplete="off"
        enterKeyHint="search"
        className={`capsule bg-porcelain placeholder:text-moss/80 w-full border-0 pr-28 outline-none ${
          xl
            ? "h-16 pl-7 text-lg shadow-[inset_0_0_0_1px_var(--color-lichen),0_24px_48px_-28px_rgb(14_42_33/0.45)] sm:h-[4.5rem] sm:text-xl"
            : "bg-mineral/70 focus:bg-porcelain h-11 pl-5 text-[0.95rem]"
        }`}
      />
      <button
        type="submit"
        className={`capsule bg-ink text-porcelain hover:bg-ink-soft absolute top-1/2 right-1.5 -translate-y-1/2 font-medium transition-colors ${
          xl ? "h-12 px-6 text-base sm:h-[3.5rem] sm:px-8" : "h-8 px-4 text-sm"
        }`}
      >
        Caută
      </button>
    </form>
  );
}
