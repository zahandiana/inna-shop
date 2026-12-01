"use client";

import { useEffect, useRef, useState } from "react";
import { SidebarNav, type NavGroup } from "./sidebar-nav";

/** Butonul „Categorii” + panoul lateral din stânga, pe ecrane mici. */
export function MobileNav({ groups }: { groups: NavGroup[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="capsule bg-mineral hover:bg-mineral-deep inline-flex h-11 items-center gap-2 px-4 text-sm font-medium"
        aria-haspopup="dialog"
      >
        <span aria-hidden className="flex flex-col gap-[3px]">
          <span className="bg-ink block h-[1.5px] w-3.5 rounded" />
          <span className="bg-ink block h-[1.5px] w-3.5 rounded" />
          <span className="bg-ink block h-[1.5px] w-2.5 rounded" />
        </span>
        Categorii
      </button>
      <dialog
        ref={ref}
        onClose={() => setOpen(false)}
        onClick={(e) => e.target === ref.current && setOpen(false)}
        aria-label="Categorii"
        className="bg-mineral text-ink m-0 mr-auto h-dvh max-h-dvh w-[min(22rem,88vw)] p-0 backdrop:bg-[rgb(14_42_33/0.35)] backdrop:backdrop-blur-sm open:animate-[drawer-in-left_.45s_var(--ease-lab)]"
      >
        <div className="flex h-full flex-col">
          <header className="flex items-center justify-between px-5 pt-5 pb-3">
            <h2 className="text-2xl font-semibold">Categorii</h2>
            <button
              type="button"
              onClick={() => setOpen(false)}
              autoFocus
              className="capsule hover:bg-porcelain h-10 px-4 text-sm font-medium"
            >
              Închide
            </button>
          </header>
          <div className="flex-1 overflow-y-auto px-2 pb-8">
            <SidebarNav groups={groups} onNavigate={() => setOpen(false)} />
          </div>
        </div>
      </dialog>
    </>
  );
}
