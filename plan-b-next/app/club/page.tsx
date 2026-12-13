import { Controls, Experience } from "@/components/experience";
import { Postcards } from "./postcards";
import "@fontsource-variable/caveat";
import "@fontsource-variable/unbounded";
import "./club.css";

export const metadata = { title: "Клуб" };

export default function Club() {
  return (
    <Experience theme="club">
      <section className="hero club-hero">
        <svg className="waves" viewBox="0 0 1440 980" preserveAspectRatio="none" aria-hidden="true">
          <path fill="#faef93" d="M0 912C121 592 398 846 453 444S627 16 827 257 1065 423 1189 191 1437 133 1500 223V1050H0Z" />
          <path fill="#ffd34b" d="M190 1004C237 647 479 919 591 579S761 689 943 578 1183 306 1231 589 1400 790 1470 703V1050H0Z"/>
          <path fill="#faa31d" d="M371 1000C410 722 652 920 706 710S878 938 1009 765 1218 619 1288 818Q1351 979 1477 825V1000Z" />
        </svg>
        <div className="club-copy">
          <h1>А бассейн<br />точно<br />открыт?</h1>
          <p>Дети уже собрались. Проверьте, что говорят гости Чарвака и Чимгана, прежде чем выезжать.</p>
          <Controls />
        </div>
        <Postcards />
        <span className="demo">Демо · данные условные</span>
        <p className="club-clock">Ташкент · Сегодня, 10:00</p>
      </section>
    </Experience>
  );
}
