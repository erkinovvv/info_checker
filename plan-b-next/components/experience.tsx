"use client";

import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import {
  ArrowLeft, ArrowRight, BadgeCheck, BookmarkCheck, Check, CircleAlert, CircleCheck,
  CircleHelp, CircleX, Clock3, RotateCcw, UsersRound, WavesLadder,
} from "lucide-react";
import { clock, placeData } from "@/lib/demo";
import { Header, type Design } from "./header";
import { Guide } from "./guide";

type Stage = "start" | "compare" | "alternative" | "saved" | "visit" | "proof";
const back: Record<Stage, Stage> = {
  start: "start", compare: "start", alternative: "compare", saved: "alternative", visit: "saved", proof: "start",
};
const steps: Record<Stage, number> = { start: 1, compare: 2, alternative: 3, saved: 3, visit: 4, proof: 4 };
const Trip = createContext<{
  family: boolean; toggleFamily: () => void; pool: boolean; togglePool: () => void; start: () => void;
} | null>(null);

export function Controls() {
  const { family, toggleFamily, pool, togglePool, start } = useContext(Trip)!;
  return (
    <div className="controls">
      <div className="options">
        <button className="option" aria-pressed={family} onClick={toggleFamily}>
          <UsersRound className="field-icon" />
          <span><small>Поездка</small>С детьми</span>
          <i>{family && <Check size={12} strokeWidth={3} />}</i>
        </button>
        <button className="option" aria-pressed={pool} onClick={togglePool}>
          <WavesLadder className="field-icon" />
          <span><small>Что важно</small>Бассейн обязателен</span>
          <i>{pool && <Check size={12} strokeWidth={3} />}</i>
        </button>
      </div>
      <button className="cta" disabled={!pool} onClick={start}>
        {pool ? "Сравнить 2 варианта" : "Выберите бассейн"}<span><ArrowRight /></span>
      </button>
    </div>
  );
}

const icons = { open: CircleCheck, closed: CircleX, unknown: CircleHelp, conflict: CircleAlert };
type Place = ReturnType<typeof placeData>;

function Card({ place }: { place: Place }) {
  const Icon = icons[place.status];
  return (
    <article className="place-card">
      <div className="place-photo">
        <Image fill sizes="(max-width: 760px) 95vw, 520px" alt="" src={`/images/${place.photo}.webp`} />
        <div><span>{place.id === "A" ? "Исходный выбор" : "Второй вариант"}</span><h2>{place.name}</h2></div>
      </div>
      <div className="place-body">
        <p>На сайте площадки: <b>«Есть бассейн»</b></p>
        <div className={`status ${place.status}`}><Icon size={23} /><b>{place.label}</b></div>
        <ol aria-label="Сообщения гостей">
          {place.sources.map((r, i) => (
            <li key={r.sourceId}>
              <UsersRound size={17} />
              <span>{r.sourceId === "b3" ? "Ваш визит" : `Группа ${i + 1}`} · {r.status === "open" ? "открыт" : "закрыт"}</span>
              <time>{clock(r.at)}</time>
            </li>
          ))}
        </ol>
      </div>
    </article>
  );
}

function Journey({ stage, family, go }: { stage: Stage; family: boolean; go: (s: Stage) => void }) {
  const [repeat, setRepeat] = useState(false);
  const now = stage === "visit" || stage === "proof" ? 660 : 600;
  const b = placeData("B", now, stage === "proof");
  const eligible = b.status === "open";
  const titles = {
    start: "", compare: "Бассейн открыт сегодня?", alternative: eligible ? "Есть план Б" : "Нужно уточнить",
    saved: "Чимган сохранён", visit: "Бассейн был открыт?", proof: "Ваш ответ учтён",
  };
  const action = (next: Stage, text: string) => (
    <button className="cta" onClick={() => go(next)}>{text}<span>{next === "start" ? <RotateCcw /> : <ArrowRight />}</span></button>
  );
  return (
    <div className="journey">
      <div className="context">
        {stage !== "proof" && <button onClick={() => go(back[stage])}><ArrowLeft size={18} />Назад</button>}
        <span>Демо · данные условные</span><span><Clock3 size={16} />{clock(now)} · Ташкент</span>
      </div>
      <div className="progress" aria-label={`Шаг ${steps[stage]} из 4`}>
        {[1, 2, 3, 4].map(i => <i key={i} className={steps[stage] >= i ? "filled" : ""} />)}
      </div>
      {stage === "compare" ? (
        <>
          <div className="compare-title">
            <p>{family && "С детьми · "}Бассейн обязателен</p>
            <h1>{titles[stage]}</h1>
          </div>
          <div className="place-grid"><Card place={placeData("A", now, false)} /><Card place={b} /></div>
          <div className="compare-cta">
            {action("alternative", eligible ? "Найти план Б" : "Уточнить у площадки")}
          </div>
        </>
      ) : (
        <div className={`detail ${stage}`}>
          {stage === "alternative" || stage === "proof" ? <Card place={b} /> :
            <div className="visit-photo"><Image src="/images/pool.webp" alt="Бассейн в горах, иллюстрация" fill sizes="(max-width: 740px) 95vw, 500px" /></div>}
          <section>
            {stage === "saved" ? <BookmarkCheck size={42} /> : stage === "proof" ? <BadgeCheck size={42} /> : <WavesLadder size={42} />}
            <h1>{titles[stage]}</h1>
            {stage === "alternative" && (eligible ? <>
              <p>В Чимгане B две группы сообщили, что бассейн открыт. Это соответствует вашему условию.</p>
              {action("saved", "Сохранить поездку")}
              <small>Только в демо, без оплаты и брони.</small>
            </> : <>
              <p>Уточните у площадки, работает ли бассейн. Контактов у учебного объекта нет.</p>
              {action("compare", "К сравнению")}
            </>)}
            {stage === "saved" && <>
              <p>Вы выбрали Чимган B. Решение сохранено только в этом демо. Это не бронь.</p>
              {action("visit", "После визита · демо")}
              <small>Время демонстрации изменится с 10:00 на 11:00.</small>
            </>}
            {stage === "visit" && <>
              <p>Сейчас 11:00. Вы уже в Чимгане B. Подтвердите, что видите на месте.</p>
              {action("proof", "Да, бассейн открыт")}
              <small>Один визит группы — одно сообщение.</small>
            </>}
            {stage === "proof" && <>
              <p>Теперь у Чимгана B <strong>{b.sources.length} разных подтверждения</strong>. Ваше сообщение добавлено в 11:00.</p>
              <button className="repeat" onClick={() => setRepeat(true)}>Подтвердить повторно</button>
              <small role="status">{repeat ? `Уже учтено: по-прежнему ${b.sources.length} разных подтверждения.` : "Повтор не добавит четвёртый источник."}</small>
              {action("start", "Начать заново · 10:00")}
            </>}
          </section>
        </div>
      )}
      <p className="caution">Визиты заданы вручную. Статус не гарантирует работу бассейна к приезду.<br />Две группы и 120 минут — гипотезы команды. Фото — иллюстрации.</p>
    </div>
  );
}

export function Experience({ theme, children }: { theme: Design; children: ReactNode }) {
  const [stage, setStage] = useState<Stage>("start");
  const [pool, setPool] = useState(true);
  const [family, setFamily] = useState(true);
  const main = useRef<HTMLElement>(null);
  const home = stage === "start";

  function go(next: Stage) {
    setStage(next);
    if (location.hash) history.replaceState(history.state, "", location.pathname);
    window.scrollTo({ top: 0, behavior: "instant" });
    requestAnimationFrame(() => main.current?.focus({ preventScroll: true }));
  }
  function reset() {
    setFamily(true);
    setPool(true);
    go("start");
  }
  return (
    <div id="start" className={`site ${theme} ${home ? "home" : "inside"}`}>
      <Header theme={theme} home={home} reset={reset} />
      <main ref={main} tabIndex={-1}>
        {home ? <>
          <Trip.Provider value={{ family, pool, toggleFamily: () => setFamily(!family), togglePool: () => setPool(!pool), start: () => go("compare") }}>
            {children}
          </Trip.Provider>
          <Guide />
        </> : <Journey key={stage} family={family} stage={stage} go={stage === "proof" ? reset : go} />}
      </main>
    </div>
  );
}
