import { Controls, Experience } from "@/components/experience";
import { Orbit } from "./orbit";
import "@fontsource-variable/manrope";
import "./signal.css";

export const metadata = { title: "Орбита" };

export default function Signal() {
  return (
    <Experience theme="signal">
      <section className="hero orbit-hero">
        <Orbit />
        <div className="signal-copy">
          <h1>Дети уже собрались.<br />Бассейн точно открыт?</h1>
          <p>Сверьте сообщения гостей перед поездкой.</p>
          <Controls />
        </div>
        <p className="demo">Демо · данные условные</p>
        <span className="orbit-clock">Ташкент · 10:00</span>
      </section>
    </Experience>
  );
}
