"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowRight, Check, ChevronDown, LayoutGrid, Menu, RotateCcw, X } from "lucide-react";

const designs = [
  { key: "lake", url: "/", name: "Панорама", source: "Авторский дизайн", number: "01" },
  { key: "sweet", url: "/sweet", name: "Лайм", source: "Sweet Tape", number: "02" },
  { key: "signal", url: "/signal", name: "Орбита", source: "Cyera", number: "03" },
  { key: "club", url: "/club", name: "Клуб", source: "Aardvark Book Club", number: "04" },
] as const;

export type Design = (typeof designs)[number]["key"];

export function Brand() {
  return (
    <span className="brand">
      <svg viewBox="0 0 52 40" width="46" height="36" aria-hidden="true">
        <circle cx="36.3" cy="8.2" r="6.3" fill="var(--sun,currentColor)" />
        <path d="M3 28 18.8 4.7l14.5 22M29 21l6.8-8.3L49 30M2 35c15-9 31 8 47 0M11 27l8-11 6 9" fill="none" stroke="currentColor" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span>Plan B</span>
    </span>
  );
}

export function DesignPicker({ theme }: { theme: Design }) {
  const ref = useRef<HTMLDialogElement>(null);
  const active = designs.find(d => d.key === theme)!;
  return (
    <>
      <button className="picker" aria-haspopup="dialog" onClick={() => ref.current?.showModal()} aria-label={`Выбрать дизайн. Сейчас ${active.number}`}>
        <LayoutGrid size={17} /><span>Дизайн {active.number}</span><ChevronDown size={15} />
      </button>
      <dialog className="designs" ref={ref} aria-labelledby="variants-title"
        onClick={e => { if (e.target === ref.current) ref.current.close(); }}>
        <div className="design-box">
          <div className="design-heading">
            <h2 id="variants-title">Выберите дизайн</h2>
            <button aria-label="Закрыть" onClick={() => ref.current?.close()}><X /></button>
          </div>
          <div className="design-grid">
            {designs.map(({ key, url, name, source, number }) => (
              <Link key={key} href={url} prefetch={false} aria-current={key === theme ? "page" : undefined}
                onClick={e => { if (key === theme) e.preventDefault(); ref.current?.close(); }}>
                <div className={`sample sample-${key}`}><span>{number}</span>{key === theme && <Check size={23} />}</div>
                <div><span><b>{name}</b><small>{source}</small></span><ArrowRight size={20} /></div>
              </Link>
            ))}
          </div>
          <p>При смене дизайна демо начнётся с первого шага.</p>
        </div>
      </dialog>
    </>
  );
}

export function Header({ theme, home, reset }: { theme: Design; home: boolean; reset: () => void }) {
  const [menu, setMenu] = useState(false);
  return (
    <header className={`site-header ${home ? "home-header" : "inner-header"}`}>
      <button className="brand-button" aria-label="Plan B — в начало" onClick={reset}><Brand /></button>
      {home ? (
        <>
          <nav aria-label="Основное меню" className={menu ? "nav visible" : "nav"} onClick={() => setMenu(false)}>
            <a href="#start">Подбор места</a>
            <a href="#how">Как это работает</a>
            <a href="#faq">Вопросы</a>
          </nav>
          <button className="nav-trigger" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label={menu ? "Закрыть меню" : "Открыть меню"}>
            {menu ? <X /> : <Menu />}
          </button>
        </>
      ) : (
        <button className="reset" onClick={reset}><RotateCcw size={16} />Сбросить</button>
      )}
      <DesignPicker theme={theme} />
    </header>
  );
}
