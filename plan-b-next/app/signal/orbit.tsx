"use client";

import { useEffect, useRef } from "react";

const rocks = [
  [1, 33, 14, 14], [13, 13, 3, 0], [24, 27, 7, 142], [69, 9, 9, 16],
  [83, 32, 5, 65], [92, 18, 13, 45], [101, 67, 14, -12], [70, 79, 6, 19],
  [25, 77, 9, 130], [36, 11, 2, 19], [87, 66, 2.4, 62], [6, 69, 5, 266],
  [65, 32, 2.2, 15], [19, 57, 2, 245], [75, 15, 2, 0], [41, 90, 3, 170],
];

function Cabin() {
  return (
    <svg className="cabin" viewBox="0 0 360 355" fill="none" stroke="#361451" strokeWidth="1.7">
      <defs>
        <linearGradient id="shell" x1=".2" y1=".92" x2=".77" y2=".07">
          <stop stopColor="#ffedff"/><stop offset=".4" stopColor="#dc8fff"/><stop offset="1" stopColor="#8240a6"/>
        </linearGradient>
        <linearGradient id="window" x1=".55" y1="0" x2=".3" y2="1">
          <stop stopColor="#321149"/><stop offset=".61" stopColor="#713294"/><stop offset="1" stopColor="#bd73f3"/>
        </linearGradient>
        <linearGradient id="shine"><stop stopColor="white" stopOpacity=".1"/><stop offset="1" stopColor="white" stopOpacity=".36"/></linearGradient>
        <clipPath id="glass"><path d="M52 105Q123 77 207 91Q224 93 226 110L235 204Q236 222 217 220Q116 213 53 236Q35 242 31 224Q17 165 36 121Q43 108 52 105Z"/></clipPath>
      </defs>
      <g transform="rotate(8 180 175)">
        <ellipse cx="176" cy="29" rx="40" ry="14" fill="#b374dc"/>
        <path d="M149 29Q144 3 171 2Q200 0 197 28Z" fill="url(#shell)"/>
        <path d="M15 180Q15 70 111 37Q210 2 284 67Q351 119 341 205Q329 308 226 335Q102 358 34 255Q16 221 15 180Z" fill="url(#shell)"/>
        <path d="M110 38Q239 20 285 182Q318 300 226 334Q331 307 341 205Q355 101 253 48Q190 12 110 38" fill="#572479" stroke="none" opacity=".66"/>
        <path d="M46 89Q150 38 301 85M86 53Q140 35 214 55M210 31Q279 76 290 302M16 196Q24 280 116 314" opacity=".55"/>
        <path d="M24 252Q154 203 329 252L318 273Q199 238 39 273Z" fill="#9e5dd3"/>
        <path d="M52 105Q123 77 207 91Q224 93 226 110L235 204Q236 222 217 220Q116 213 53 236Q35 242 31 224Q17 165 36 121Q43 108 52 105Z" fill="url(#window)" stroke="#6b3683" strokeWidth="6"/>
        <g clipPath="url(#glass)" stroke="none">
          <path d="m21 87 51-8L202 229l-61 6zm68-11h12l126 150h-14Z" fill="url(#shine)"/>
          <path d="M-2 240 85 187l17 8 40-40 28 29 18-11 49 35v50H0Z" fill="#d09af7" opacity=".32"/>
          <path d="m23 240 66-28 16 4 56-24 43 12 29-20 18 41-198 31Z" fill="#fff" opacity=".21"/>
        </g>
        <path d="M256 104Q297 105 317 121Q336 163 329 221Q329 236 316 232L267 220Q256 218 256 207L246 115Q245 103 256 104Z" fill="url(#window)" strokeWidth="4"/>
        <path d="m268 110 48 110-28-7-32-102Z" fill="url(#shine)" stroke="none"/>
        <path d="M82 301Q149 277 281 308L263 321Q165 304 105 316Z" fill="#a658bf"/>
        <ellipse cx="181" cy="324" rx="61" ry="13" fill="#532475"/>
        <ellipse cx="178" cy="328" rx="40" ry="7" fill="#deffa9"/>
        <path d="M49 97Q105 55 161 58L129 70Q85 79 49 97" fill="#ffefff" opacity=".66" stroke="none"/>
        <path d="M100 120h14m-7-7v14M166 139h8m-4-4v8" stroke="#fff6d7" strokeWidth="2" strokeLinecap="round"/>
        <circle cx="251" cy="261" r="5" fill="#d6ff90"/>
        <circle cx="266" cy="263" r="5" fill="#e8a5ff"/>
        <circle cx="281" cy="266" r="5" fill="#e8a5ff"/>
      </g>
    </svg>
  );
}

export function Orbit() {
  const sky = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!matchMedia("(hover:hover) and (prefers-reduced-motion:no-preference)").matches) return;
    const track = (e: PointerEvent) => {
      sky.current?.style.setProperty("--mx", `${(e.clientX / innerWidth - .5) * 34}px`);
      sky.current?.style.setProperty("--my", `${(e.clientY / innerHeight - .5) * 24}px`);
    };
    window.addEventListener("pointermove", track, { passive: true });
    return () => window.removeEventListener("pointermove", track);
  }, []);
  return (
    <div className="cosmos" aria-hidden="true" ref={sky}>
      <svg className="horizon" viewBox="0 0 1440 360" preserveAspectRatio="none" fill="#371054" stroke="#200f37">
        <path d="M0 44 50 55 172 82 223 120 276 119 411 213 483 229 670 367H0ZM955 360 1042 283 1110 268 1214 180 1280 213 1380 113 1441 90V360Z" fill="#af60cf"/>
        <path d="m0 64 94 46 41 1 70 37 88 32 105 83 95 33 80 80H0ZM1000 360 1101 307l41-56 75-42 86 25 94-120 43 23v225Z" fill="#8028a8"/>
        <path d="m0 118 98 12 33 47 80 35 73 18 26 45 56 15 118 70H0ZM1077 360l125-95 88 5 58-27 92-105v222Z"/>
        <path d="m0 226 111 16 32 50 64 13 76 55H0Zm1264 134 74-67 44-9 58-46v122Z" fill="#1c0b35"/>
      </svg>
      <div className="orbit-plane">
        {rocks.map(([left, top, size, turn], i) => (
          <div className={`matter m-${i % 5}`} key={i} style={{ left: `${left}%`, top: `${top}%`, width: `${size}%`, transform: `translate(-50%,-50%) rotate(${turn}deg)` }}>
            <svg viewBox="0 0 100 92" stroke="#230d31" fill="currentColor" strokeWidth=".9" style={{ animationDelay: `${i * -.7}s` }}>
              <path d="M5 36 34 6 67 2 87 19 97 46 88 73 59 90 22 81 2 58Z"/>
              <path d="m5 36 25 4 36-24 21 3-20-17-33 4Z" fill="#e6b3ff" opacity=".23"/>
              <path d="m30 40 21 28 37 5 9-27-10-27-21-3Z" fill="#040211" opacity=".22"/>
              <path d="m2 58 11-15 17-3 21 28 37 5-29 17-37-9Z" fill="#170823" opacity=".45"/>
            </svg>
          </div>
        ))}
        {[[19,36,12],[35,29,78],[81,22,33],[90,59,110],[12,82,32],[59,74,56]].map(([left,top,turn],i)=>
          <span key={i} className="crystal" style={{left:`${left}%`,top:`${top}%`, transform:`rotate(${turn}deg)`,animationDelay:`-${i}s`}}/>
        )}
      </div>
      <div className="vessel"><Cabin /></div>
    </div>
  );
}
