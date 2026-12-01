"use client";

import { useState } from "react";

export function ProductGallery({
  images,
  name,
}: {
  images: { src: string; alt: string | null }[];
  name: string;
}) {
  const [active, setActive] = useState(0);
  const current = images[active];

  return (
    <div className="flex flex-col gap-3">
      <div className="plate grid aspect-square place-items-center p-[10%]">
        {current ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={current.src}
            src={current.src}
            alt={current.alt || name}
            className="size-full animate-[fade_.4s_ease] object-contain mix-blend-multiply"
          />
        ) : (
          <span className="text-moss text-sm">Fără imagine</span>
        )}
      </div>
      {images.length > 1 ? (
        <ul className="flex gap-2 overflow-x-auto" aria-label="Imagini produs">
          {images.map((img, i) => (
            <li key={img.src}>
              <button
                type="button"
                onClick={() => setActive(i)}
                aria-current={i === active ? "true" : undefined}
                aria-label={`Imaginea ${i + 1} din ${images.length}`}
                className="plate aria-[current=true]:ring-ink grid size-20 place-items-center rounded-2xl p-2 aria-[current=true]:ring-2"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.src} alt="" className="size-full object-contain mix-blend-multiply" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
