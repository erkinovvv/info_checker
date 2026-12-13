"use client";

import { useState } from "react";
import Image from "next/image";
import { ArrowRight, MapPin } from "lucide-react";

function Sun() {
  return (
    <svg className="sunny" viewBox="0 0 176 176" aria-hidden="true">
      <path stroke="#161616" strokeWidth="3" fill="#ff83c9" d="m87 3 14 19 22-12 4 23 25-2-5 25 23 9-16 20 18 16-23 10 7 24-24 1-1 25-23-9-12 21-17-18-18 16-8-24-25 5 3-25-24-6 15-22-19-14 20-16L9 47l25-4V18l24 8L70 6l11 14Z" />
      <g transform="rotate(10 88 88)" fill="#0e0b12">
        <path d="M32 63q25-6 52 3h9q30-10 53-2l-2 8-5 1q-6 30-26 25-13-2-19-24h-9q-5 24-25 24-15-1-20-25l-7-2Z"/>
        <path d="m54 72 10 2m40-1 9-1" stroke="#fff" strokeWidth="4" strokeLinecap="round"/>
        <path d="M63 109q26 32 53-1M58 112l8-7m45-1 10 7" stroke="#100c0e" fill="none" strokeWidth="4" strokeLinecap="round"/>
      </g>
    </svg>
  );
}

export function Postcards() {
  const [flip, setFlip] = useState(false);
  return (
    <figure className="postcards">
      <span className="handnote">Куда махнём?</span>
      <button onClick={() => setFlip(!flip)} aria-label="Сменить открытку" aria-pressed={flip}>
        {["Чарвак A", "Чимган B"].map((place, i) =>
          <span key={place} className={`postcard card-${i} ${flip === (i === 0) ? "front" : "behind"}`}>
            <span className="post-title"><MapPin />{place}</span>
            <span className="post-image">
              <Image src={`/images/${i ? "peaks" : "shore"}.webp`} fill alt="" sizes="(max-width: 720px) 54vw, 32vw" loading="eager" />
            </span>
            <span className="post-footer"><b>Plan B</b>Ташкентская область</span>
          </span>
        )}
        <Sun />
        <span className="flip-arrow"><ArrowRight /></span>
      </button>
    </figure>
  );
}
