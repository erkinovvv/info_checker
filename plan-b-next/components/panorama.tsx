"use client";

import Image from "next/image";
import { useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight } from "lucide-react";

const views = [
  ["lagoon", "Лодка на горном озере"],
  ["shore", "Бирюзовый залив"],
  ["peaks", "Зелёные склоны Чимгана"],
];

export function Panorama() {
  const [index, setIndex] = useState(0);
  const [name, label] = views[index];
  return (
    <>
      <div className="panorama">
        <Image key={name} src={`/images/${name}.webp`} alt="" fill preload unoptimized />
      </div>
      <a className="down" href="#how" aria-label="Перейти к описанию"><ArrowDown size={23} /></a>
      <div className="gallery" role="group" aria-label="Иллюстрации">
        <span className="sr" aria-live="polite">{label}</span>
        <button aria-label="Предыдущее фото" onClick={() => setIndex((index + views.length - 1) % views.length)}><ArrowLeft size={19} /></button>
        {views.map(([file, title], i) => (
          <button key={file} aria-pressed={index === i} className="thumb" onClick={() => setIndex(i)} aria-label={title}>
            <Image src={`/images/${file}-small.webp`} alt="" width={64} height={45} unoptimized />
          </button>
        ))}
        <button aria-label="Следующее фото" onClick={() => setIndex((index + 1) % views.length)}><ArrowRight size={19} /></button>
      </div>
    </>
  );
}
