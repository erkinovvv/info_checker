import { MapPin } from "lucide-react";
import { Controls, Experience } from "@/components/experience";
import { Panorama } from "@/components/panorama";
import "@fontsource/lora/cyrillic-500-italic.css";
import "@fontsource/lora/latin-500-italic.css";
import "./lake.css";

export default function Home() {
  return (
    <Experience theme="lake">
      <section className="hero lake-hero">
        <Panorama />
        <div className="lake-copy">
          <p className="region"><MapPin size={17} />Ташкентская область<span />Сегодня, 10:00</p>
          <h1>Выходные<br /><em>без сюрпризов</em></h1>
          <p className="lake-sub">Узнайте, открыт ли бассейн сегодня, <br className="wide-break" />по свежим сообщениям гостей.</p>
          <Controls />
        </div>
        <span className="demo">Демо · данные условные</span>
      </section>
    </Experience>
  );
}
