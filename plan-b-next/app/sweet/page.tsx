import Image from "next/image";
import { ArrowDown } from "lucide-react";
import { Controls, Experience } from "@/components/experience";
import "@fontsource-variable/roboto-condensed";
import "@fontsource-variable/caveat";
import "./sweet.css";

export const metadata = { title: "Лайм" };

function Lettering({ text }: { text: string }) {
  return <span className="lettering" aria-hidden="true">{[...text].map((c, i) =>
    <span style={{ animationDelay: `${i * 36}ms` }} key={i}>{c === " " ? "\u00a0" : c}</span>
  )}</span>;
}

export default function Sweet() {
  return (
    <Experience theme="sweet">
      <section className="hero sweet-hero">
        <p className="stamp">Ташкентская область<br />Сегодня · 10:00</p>
        <div className="poster">
          <h1 aria-label="Пора к воде!"><Lettering text="ПОРА" /><Lettering text="К ВОДЕ!" /></h1>
          <div className="doodle">
            А бассейн<br />точно открыт?
            <svg width="99" height="72" viewBox="0 0 99 72" aria-hidden="true"><path d="M5 4Q5 72 92 57M78 47 94 57 78 69" /></svg>
          </div>
          <div className="inflatable"><Image src="/images/ring.webp" width={950} height={856} alt="" preload unoptimized /></div>
          <svg className="spark" aria-hidden="true" viewBox="0 0 100 100"><path d="M52 3v94M4 50h92M18 16l65 69m2-68L17 83" /></svg>
        </div>
        <Controls />
        <span className="demo">Демо · данные условные</span>
        <a href="#how" className="tape-link">Как это работает <ArrowDown size={19} /></a>
      </section>
    </Experience>
  );
}
