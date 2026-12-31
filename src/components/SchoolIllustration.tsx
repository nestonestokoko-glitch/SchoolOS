"use client";

import React, { useId } from "react";

export type SchoolScene = "campus" | "students" | "attendance" | "fees" | "learning" | "library" |
  "enrolment" | "timetable" | "exams" | "notices" | "staff" | "reports" | "settings" | "portal" | "admin";

const p = {
  ink: "#33264f", deep: "#593392", violet: "#8553df", lilac: "#b99af3", pale: "#e2d5ff",
  paper: "#fffaf3", white: "#fffdfd", mint: "#8dd6ca", teal: "#439e9c",
  peach: "#ffbe99", gold: "#ffd477", pink: "#f4a9c4", blue: "#a9b9eb",
};

type ArtProps = { hatch: string };

function Shade({ d, hatch }: { d: string; hatch: string }) {
  const stipple = hatch.replace("hatch-", "stipple-");
  return <g stroke="none">
    <path d={d} fill={hatch} opacity=".43" />
    <path d={d} fill={stipple} opacity=".65" />
  </g>;
}

function Spark({ x, y, s = 1, color = p.violet }: { x: number; y: number; s?: number; color?: string }) {
  return <path transform={`translate(${x} ${y}) scale(${s})`} d="M0-13Q2-2 12 0 2 2 0 13-2 3-12 0-2-2 0-13Z" fill={color} strokeWidth="1.6" />;
}

function Cloud({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return <g transform={`translate(${x} ${y}) scale(${s})`} strokeWidth="1.7">
    <path d="M0 19q-4-12 12-14 6-18 22-12 10-9 23 3 17-2 22 13 16 0 18 10Z" fill={p.white} />
    <path d="M8 24q27 3 53 0" fill="none" opacity=".5" />
  </g>;
}

function Balloon({ x, y, s = 1, hatch }: ArtProps & { x: number; y: number; s?: number }) {
  return <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M0 29c-9-11-25-24-25-43 0-17 11-28 25-29 17 0 27 13 26 29C24 4 9 18 0 29Z" fill={p.violet} />
    <path d="M0 29C-13 6-15-25 0-43 11-29 14 3 0 29Z" fill={p.pale} />
    <path d="M-18-30q-9 22 9 44M17-31q10 22-8 45" fill="none" stroke={p.deep} strokeWidth="1.5" />
    <Shade d="M9-37q21 14 11 39L0 29q13-31 9-66Z" hatch={hatch} />
    <path d="M-5 28l-2 8 14 1-2-9m-8 10-2 9 12 1 1-10" fill={p.peach} />
    <path d="M1 49q13 16 2 28t5 22" fill="none" strokeWidth="1.5" />
  </g>;
}

function Tree({ x, y, s = 1, hatch }: ArtProps & { x: number; y: number; s?: number }) {
  return <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-5 55-2 13 5 9l3 46Z" fill={p.peach} />
    <path d="M-3 24q-24 7-29-10-8-11 1-23-3-17 13-22 11-12 24-5 18-3 23 13 14 9 7 25-1 17-17 21-8 8-22 1Z" fill={p.mint} />
    <Shade d="M-30 1q9 20 29 17 19 4 34-19 0 20-18 26-14 6-25-1-22 3-20-23Z" hatch={hatch} />
    <path d="M0 32V-15m0 31L-17 3m17 5 17-17M-18-15l6-5m25-5 7 5" fill="none" strokeWidth="1.5" />
    <path d="M-15 58q17-4 33-1" fill="none" strokeWidth="1.5" />
  </g>;
}

function Student({ x, y, s = 1, shirt = p.violet, flip = false }: {
  x: number; y: number; s?: number; shirt?: string; flip?: boolean;
}) {
  return <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`} strokeWidth="2">
    <path d="M-12 27q-13 0-15 14l3 15 13-2 4-23Z" fill={p.peach} />
    <path d="M-10 53l-4 26-9 3q-4 3 2 5l15-1 8-27 5 22 12 3q6 0 3-5l-9-5-5-27Z" fill={p.deep} />
    <path d="M-11 25q10-7 22 1l9 21-8 5-7-14 3 22-22-1 2-23-9 16-7-4Z" fill={shirt} />
    <path d="M-9 10q-1-13 12-14 13 1 14 13l-2 10q-7 11-17 6-9-4-7-15Z" fill={p.peach} />
    <path d="M-10 12q-6-14 6-19 13-6 22 6l1 7q-10-4-18 1l-4 7Z" fill={p.deep} />
    <path d="M8 12h1m3 6q-3 3-6 1M-7 29l-2 22" fill="none" strokeWidth="1.4" />
    <path d="M-27 89q26-3 54-1" fill="none" strokeWidth="1.3" opacity=".5" />
  </g>;
}

function Window({ x, y }: { x: number; y: number }) {
  return <g transform={`translate(${x} ${y})`} strokeWidth="1.8">
    <path d="M0 34V9q1-10 10-10t11 10v25Z" fill={p.mint} />
    <path d="M10 1v33M1 15h19m-23 21h27" fill="none" />
    <path d="M3 27l5-7m5 8 5-8" fill="none" stroke={p.white} strokeWidth="1.5" />
  </g>;
}

function Campus({ hatch }: ArtProps) {
  return <>
    <Cloud x={49} y={62} s={.78} /><Cloud x={441} y={76} s={.9} />
    <path d="M29 282q56-50 114-25 43-52 106-26 69-33 140-7 83-32 140 13 54-9 87 32l-6 43-580 4Z" fill={p.pale} stroke="none" />
    <path d="M21 304q77-28 157-16 116-24 223-8 110-28 217 13l-8 37q-105 26-236 24-172 13-319-18Z" fill={p.mint} />
    <path d="M24 311q81 26 163 29 208 22 422-20l-1 12q-175 36-350 26Q99 350 28 323Z" fill={p.teal} />
    <Shade d="M28 321q198 65 580 6l-9 9q-260 55-521-1Z" hatch={hatch} />
    <path d="M81 305q98 13 188 2l72-45 42 7-53 46q97 16 219-3" fill={p.pale} />
    <path d="M119 280V154l34-19 38 14v124Z" fill={p.lilac} />
    <Shade d="M119 280V154l34-19 38 14v124Z" hatch={hatch} />
    <path d="M151 274V153l357-1v122Z" fill={p.paper} />
    <path d="M137 155l34-36 330-3 29 35-22 5-339 4Z" fill={p.violet} />
    <path d="M137 155l33-34 338-4-20 14-321 3Z" fill={p.lilac} />
    <path d="M174 126l319-4m-328 13 331-5m-337 14 332-5" fill="none" strokeWidth="1.3" />
    <Shade d="M144 151l29-27 318-4-14 16-312 14Z" hatch={hatch} />
    <path d="M151 159l119-3m130 0 106-2m-354 54 112-1m132 1 110-2" fill="none" strokeWidth="1.2" opacity=".55" />
    <path d="M159 265l14 1m44-6 14 1m171 2 16-1m65 4 15-1" fill="none" strokeWidth="1.3" opacity=".6" />
    {[173, 212, 251, 405, 444, 483].map(x => <React.Fragment key={x}>
      <Window x={x} y={172} /><Window x={x} y={223} />
    </React.Fragment>)}
    <path d="M280 274V130l52-47 55 43v149Z" fill={p.pale} />
    <path d="M270 132l61-56 67 50-11 8-55-42-51 48Z" fill={p.violet} />
    <path d="M331 76l25-13 61 48-19 15Z" fill={p.lilac} />
    <path d="M301 137l30-25 32 24Z" fill={p.paper} />
    <circle cx="333" cy="145" r="16" fill={p.gold} />
    <path d="M333 134v11l7 4m-20-4h3m20 0h3" fill="none" strokeWidth="1.5" />
    <path d="M310 275v-42q0-22 23-22t23 22v42Z" fill={p.deep} />
    <path d="M316 273v-37q0-17 17-17t17 17v37m-17-51v51m-16-31h32" fill="none" stroke={p.pale} strokeWidth="1.7" />
    <path d="M278 274l112-2 12 9-127 3Zm-6 11 133-3 10 8-148 4Z" fill={p.paper} />
    <path d="M291 158h82m-77 7h72" fill="none" strokeWidth="1.4" />
    <Tree x={91} y={230} s={1.28} hatch={hatch} /><Tree x={553} y={220} s={1.5} hatch={hatch} />
    <Student x={235} y={275} s={.72} shirt={p.pink} /><Student x={433} y={280} s={.66} shirt={p.violet} flip />
    <path d="M56 342q17 2 29 5m423-5 50-5m-448 18 37 2m338 1 41-4" fill="none" strokeWidth="1.3" opacity=".65" />
    <Balloon x={420} y={48} s={.65} hatch={hatch} />
    <Spark x={111} y={115} s={.7} /><Spark x={508} y={55} s={.55} color={p.peach} />
  </>;
}

function Students({ hatch }: ArtProps) {
  return <>
    <Cloud x={77} y={73} s={.8} /><Spark x={488} y={78} /><Spark x={121} y={170} s={.6} />
    <path d="M102 313q93-19 194-9 106-20 224 8l-18 17q-214 31-396 0Z" fill={p.pale} stroke="none" />
    <g transform="rotate(8 442 204)">
      <rect x="389" y="126" width="105" height="130" rx="12" fill={p.lilac} />
      <path d="M399 139h85v105h-85Z" fill={p.paper} /><circle cx="441" cy="169" r="16" fill={p.peach} />
      <path d="M418 203q3-24 23-23 21 0 24 23Z" fill={p.mint} />
      <path d="M412 218h56m-49 9h41" fill="none" strokeWidth="1.8" />
    </g>
    <Student x={216} y={141} s={2.05} shirt={p.mint} />
    <Student x={330} y={151} s={1.85} shirt={p.violet} flip />
    <path d="M158 322q105 7 218 0m24 12 66-3" fill="none" strokeWidth="1.4" />
    <Shade d="M184 303l-18 13 55 4 12-9Z" hatch={hatch} />
  </>;
}

function Calendar({ x = 0, y = 0, s = 1, hatch }: ArtProps & { x?: number; y?: number; s?: number }) {
  return <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-4 19 15 0h154l13 14-4 139-17 14H9Z" fill={p.lilac} />
    <path d="M-5 18q2-10 14-10h150q13 0 14 13l-2 128q0 10-12 11H8q-12 0-12-13Z" fill={p.paper} />
    <path d="M-4 21q1-13 14-13h149q13 0 14 13l-1 25H-4Z" fill={p.violet} />
    <path d="M18-2q4-10 9-1l-1 22m102-21q5-10 10-1l-1 22" fill="none" strokeWidth="5" />
    <path d="M16 63h139m-139 28h139m-139 28h139M46 55v83m34-83v83m34-83v83" fill="none" strokeWidth="1.4" opacity=".65" />
    <path d="M88 96q10-17 20-3 9 17-8 25-19 8-25-8-5-10 4-18Z" fill={p.mint} />
    <path d="M83 103l8 8 15-17" fill="none" strokeWidth="3" />
    <Shade d="M159 49h12l-1 100q0 10-12 10H8l-9-7h150Z" hatch={hatch} />
  </g>;
}

function Attendance({ hatch }: ArtProps) {
  return <>
    <Cloud x={80} y={80} s={.8} /><Spark x={511} y={113} s={.8} />
    <path d="M91 316q188-22 429 1l-23 16q-199 15-406-5Z" fill={p.pale} stroke="none" />
    <g transform="translate(125 119) rotate(-7)"><Calendar s={1.2} hatch={hatch} /></g>
    <Student x={426} y={184} s={1.55} shirt={p.peach} />
    <path d="M132 330q125 3 225-2m41 5 75-2" fill="none" strokeWidth="1.5" />
  </>;
}

function Book({ hatch }: ArtProps) {
  return <>
    <path d="M102 257q83-31 204 20 83-59 219-49l-13 74q-109-8-205 34-108-47-198-24Z" fill={p.violet} />
    <path d="M105 241q90-35 201 17 90-60 216-46l-13 76q-105-10-203 34-103-45-196-25Z" fill={p.paper} />
    <path d="M306 258v64m-187-68q82-24 167 17m-161-3q78-24 160 16m-156-2q73-21 150 15m46-30q79-43 178-42m-178 56q76-40 174-40m-172 53q74-36 167-37" fill="none" strokeWidth="1.7" />
    <Shade d="M106 278q96-19 199 26v17q-104-43-195-24Z" hatch={hatch} />
    <path d="M412 225l-6 49 12-9 9 5 7-48Z" fill={p.pink} />
  </>;
}

function Learning({ hatch }: ArtProps) {
  return <>
    <Cloud x={80} y={74} s={.8} /><Spark x={494} y={87} /><Spark x={132} y={159} s={.6} />
    <g transform="translate(310 125) rotate(-12)">
      <circle r="68" fill={p.mint} />
      <path d="M-51-42l19 4 7 18-13 9 14 17 16 1 9 20-13 25-15-6-6-23-14-10-11-24Zm61-20 9 14 19 2 12 17-8 9-18-6-10 12-9-8-2-15Z" fill={p.pale} />
      <path d="M-60 24q52 20 122-1M-60-22q53 16 117-1M0-67q-37 67 0 134m0-134q37 67 0 134" fill="none" strokeWidth="1.2" opacity=".6" />
      <Shade d="M14-66q73 18 49 94-14 29-53 38 35-51 4-132Z" hatch={hatch} />
    </g>
    <Book hatch={hatch} />
    <g transform="translate(475 115) rotate(31)"><path d="M-7 0H8v97l-8 19-8-19Z" fill={p.peach} /><path d="M-8 97H8l-8 19Z" fill={p.paper} /><path d="M-2 112l2 4 3-5M0 4v91" fill="none" /></g>
  </>;
}

function Library({ hatch }: ArtProps) {
  return <>
    <Cloud x={72} y={76} s={.75} /><Spark x={512} y={88} s={.8} />
    <g transform="rotate(-3 310 170)">
      <path d="M160 237V119q0-57 56-57h167q48 0 48 54v122Z" fill={p.lilac} />
      <path d="M172 230V121q0-46 46-46h157q43 0 43 46v109Z" fill={p.deep} />
      {[0, 1].map(row => <g key={row} transform={`translate(0 ${row * 61})`}>
        {[0, 1, 2, 3, 4, 5].map((n) => <g key={n} transform={`translate(${186 + n * 36} 104) rotate(${n === 4 ? 9 : n === 1 ? -5 : 0})`}>
          <rect x="0" y={n % 2 ? 2 : -7} width="27" height={n % 2 ? 46 : 55} rx="3" fill={[p.mint, p.peach, p.pale, p.violet, p.gold, p.pink][n]} />
          <path d="M4 5h19m-19 30h19" fill="none" strokeWidth="1.3" />
        </g>)}
        <path d="M172 153h246v9H172Z" fill={p.paper} />
      </g>)}
      <Shade d="M403 99q15 7 15 24v108h-15Z" hatch={hatch} />
    </g>
    <Book hatch={hatch} />
    <path d="M112 344q120 6 209 1m46 1 119-4" fill="none" strokeWidth="1.5" opacity=".6" />
  </>;
}

function Enrolment({ hatch }: ArtProps) {
  return <>
    <Cloud x={76} y={79} s={.75} /><Spark x={502} y={93} /><Spark x={131} y={215} s={.6} color={p.peach} />
    <g transform="rotate(-7 280 192)">
      <path d="M171 85l14-10h165l12 14v220l-15 11H171Z" fill={p.lilac} />
      <rect x="160" y="79" width="187" height="229" rx="10" fill={p.paper} />
      <path d="M219 78q0-13 12-13h41q12 0 12 13v11h-65Z" fill={p.violet} />
      <rect x="178" y="105" width="65" height="76" rx="7" fill={p.pale} />
      <circle cx="210" cy="129" r="14" fill={p.peach} />
      <path d="M187 170q3-25 23-25t23 25Z" fill={p.mint} />
      <path d="M256 116h70m-70 15h53m-53 16h63m-139 52h146m-146 18h122m-122 18h142m-142 18h93" fill="none" strokeWidth="1.8" />
      <Shade d="M333 92h12v205h-12Z" hatch={hatch} />
    </g>
    <g transform="translate(416 169) rotate(28)">
      <path d="M-9 0H9v112l-9 22-9-22Z" fill={p.gold} />
      <path d="M-9 112H9l-9 22Z" fill={p.paper} /><path d="M-3 127l3 7 3-7M0 5v102" fill="none" strokeWidth="1.6" />
      <path d="M-9 0v-15q9-9 18 0V0Z" fill={p.pink} />
    </g>
    <g transform="translate(457 239) rotate(12)"><circle r="28" fill={p.mint} />
      <path d="M-13 0l10 10 17-20" fill="none" strokeWidth="3" /></g>
    <path d="M132 334q139 7 261-1m30 1 59-2" fill="none" strokeWidth="1.5" />
  </>;
}

function Fees({ hatch }: ArtProps) {
  return <>
    <Spark x={121} y={110} /><Cloud x={425} y={70} s={.8} /><Spark x={510} y={182} s={.65} />
    <path d="M99 318q176-25 435-1l-19 17q-202 19-415-4Z" fill={p.pale} stroke="none" />
    <g transform="rotate(-8 273 198)">
      <path d="M185 72h157l7 224-16-7-15 11-15-10-15 10-15-10-15 10-15-10-15 10-15-10-15 10-17-9Z" fill={p.paper} />
      <path d="M199 93h128v27H199Z" fill={p.lilac} /><path d="M202 140h119m-119 15h91m-91 16h118m-118 16h79m-79 31h115m-115 16h73" fill="none" strokeWidth="1.7" />
      <Shade d="M332 84h10l7 212-15-7Z" hatch={hatch} />
    </g>
    {[0, 1, 2, 3].map(i => <g key={i} transform={`translate(${383 + (i % 2) * 3} ${277 - i * 13})`}>
      <path d="M-40-3v11q39 22 80 0V-3Z" fill={p.peach} /><ellipse cy="-3" rx="40" ry="13" fill={p.gold} />
    </g>)}
    <g transform="translate(446 219) rotate(17)"><circle r="29" fill={p.gold} /><circle r="22" fill="none" strokeWidth="1.5" />
      <path d="M-8-11H8m-16 6H8M-4-11q13 7 0 14l11 12" fill="none" strokeWidth="2" /></g>
    <path d="M129 333h64m245 0 50-2" fill="none" strokeWidth="1.5" />
  </>;
}

function Timetable({ hatch }: ArtProps) {
  return <>
    <Cloud x={77} y={77} s={.8} /><Spark x={514} y={99} />
    <g transform="translate(144 100) rotate(-5 100 90)"><Calendar s={1.4} hatch={hatch} /></g>
    <g transform="translate(446 240) rotate(12)">
      <circle r="56" fill={p.lilac} /><circle r="47" fill={p.paper} />
      {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map(a =>
        <path key={a} d="M0-40v6" transform={`rotate(${a})`} fill="none" strokeWidth="2" />)}
      <path d="M0 0v-24m0 24 22 10" fill="none" strokeWidth="3" /><circle r="4" fill={p.violet} />
    </g>
    <path d="M118 330q129 5 242 0m43 1 87 0" fill="none" strokeWidth="1.4" />
  </>;
}

function Exams({ hatch }: ArtProps) {
  return <>
    <Cloud x={90} y={70} s={.8} /><Spark x={495} y={96} /><Spark x={121} y={199} s={.6} />
    <g transform="rotate(-7 260 195)">
      <path d="M166 80h178l17 15v216H178l-12-16Z" fill={p.lilac} />
      <path d="M154 78h178l16 17v203H154Z" fill={p.paper} />
      <path d="M169 96h148v27H169Z" fill={p.pale} />
      <path d="M174 143h150m-150 16h112m-112 19h147m-147 17h97" fill="none" strokeWidth="1.8" />
      <Shade d="M330 97h16v199h-16Z" hatch={hatch} />
      <path d="M222 253l-7 36 15-7 11 9 6-38" fill={p.violet} />
      <circle cx="234" cy="240" r="20" fill={p.gold} /><path d="M225 239l7 6 11-13" fill="none" />
    </g>
    <g transform="translate(427 151) rotate(8)">
      <path d="M-32 0q-30-5-25 18 4 23 27 25m62-43q30-5 25 18-4 23-27 25" fill="none" strokeWidth="5" />
      <path d="M-35-4h70q0 47-28 58v20h20v12h-54V74h20V54Q-34 42-35-4Z" fill={p.gold} />
      <path d="M-20 5q1 26 13 34m-18 44h50" fill="none" strokeWidth="1.6" />
    </g>
    <path d="M139 327q163 8 327-1" fill="none" strokeWidth="1.5" />
  </>;
}

function Notices({ hatch }: ArtProps) {
  return <>
    <Cloud x={82} y={84} s={.8} /><Spark x={495} y={89} /><Spark x={138} y={228} s={.6} />
    <g transform="translate(310 196) rotate(-12)">
      <path d="M-115-31h41l108-53v151l-108-48h-41q-12-18 0-50Z" fill={p.lilac} />
      <path d="M-75-31 34-84v151L-75 19Z" fill={p.violet} />
      <Shade d="M-72-24 28-71V57l-99-43Z" hatch={hatch} />
      <ellipse cx="35" cy="-8" rx="16" ry="76" fill={p.pale} />
      <ellipse cx="39" cy="-8" rx="7" ry="57" fill={p.deep} />
      <path d="M-88 19l10 45 22-4-8-35Z" fill={p.peach} />
      <path d="M67-48l24-17m-18 53 31-3m-37 39 28 12" fill="none" stroke={p.violet} strokeWidth="3" />
    </g>
    <g transform="translate(411 254) rotate(10)"><path d="M0 0q0-14 14-15h58q13 0 13 14v25q0 12-14 12H32L16 48l2-12Q0 36 0 22Z" fill={p.mint} />
      <path d="M14 0h54m-54 12h40" fill="none" strokeWidth="1.8" /></g>
    <path d="M133 319q143-10 322 1" fill="none" strokeWidth="1.5" />
  </>;
}

function Staff({ hatch }: ArtProps) {
  return <>
    <Cloud x={76} y={74} s={.7} /><Spark x={503} y={80} />
    <g transform="rotate(3 358 172)">
      <rect x="237" y="81" width="271" height="172" rx="10" fill={p.lilac} />
      <rect x="248" y="91" width="248" height="148" rx="4" fill={p.teal} />
      <path d="M273 115h93m-93 15h68m34 30 25-36 31 36Zm-89 29h179m-179 15h123" fill="none" stroke={p.paper} strokeWidth="2.2" />
      <Shade d="M477 96h16v139h-16Z" hatch={hatch} />
    </g>
    <Student x={193} y={151} s={2.1} shirt={p.violet} />
    <path d="M221 230l51-55" fill="none" strokeWidth="3" /><circle cx="273" cy="174" r="3" fill={p.gold} />
    <path d="M131 334q166-9 346-1" fill="none" strokeWidth="1.5" />
  </>;
}

function Reports({ hatch }: ArtProps) {
  return <>
    <Cloud x={82} y={73} s={.8} /><Spark x={499} y={82} />
    <g transform="rotate(-5 289 200)">
      <path d="M159 93l17-13h241l10 12v211l-17 15H161Z" fill={p.lilac} />
      <rect x="151" y="89" width="261" height="215" rx="10" fill={p.paper} />
      <path d="M173 109h93m-93 14h63m-63 145h211m-211-126v126" fill="none" strokeWidth="1.8" />
      <path d="M189 266v-41h29v41Z" fill={p.peach} /><path d="M233 266v-71h29v71Z" fill={p.lilac} />
      <path d="M277 266v-97h29v97Z" fill={p.mint} /><path d="M321 266v-119h29v119Z" fill={p.violet} />
      <Shade d="M338 149h12v116h-12Z" hatch={hatch} />
    </g>
    <g transform="translate(435 238) rotate(-38)"><path d="M-7 30v63q7 9 14 0V30Z" fill={p.peach} />
      <circle r="40" fill={p.violet} /><circle r="30" fill={p.pale} /><path d="M-20-7q5-15 20-16" fill="none" stroke={p.white} strokeWidth="3" /></g>
    <path d="M126 328q145 8 279-1" fill="none" strokeWidth="1.5" />
  </>;
}

function Settings({ hatch }: ArtProps) {
  return <>
    <g transform="translate(15 36) scale(.88)"><Campus hatch={hatch} /></g>
    <g transform="translate(469 248) rotate(10)">
      <path d="M-12-46h24l4 13 12 5 12-6 15 17-10 11v13l10 10-13 20-15-5-11 5-5 13H-9l-5-14-11-5-14 5-14-18 9-12V-6l-10-10 14-19 15 6 11-4Z" fill={p.violet} />
      <circle r="19" fill={p.paper} /><circle r="9" fill={p.mint} />
    </g>
  </>;
}

function SceneArt({ scene, hatch }: ArtProps & { scene: SchoolScene }) {
  switch (scene) {
    case "campus": case "admin": return <Campus hatch={hatch} />;
    case "students": case "portal": return <Students hatch={hatch} />;
    case "attendance": return <Attendance hatch={hatch} />;
    case "fees": return <Fees hatch={hatch} />;
    case "learning": return <Learning hatch={hatch} />;
    case "library": return <Library hatch={hatch} />;
    case "enrolment": return <Enrolment hatch={hatch} />;
    case "timetable": return <Timetable hatch={hatch} />;
    case "exams": return <Exams hatch={hatch} />;
    case "notices": return <Notices hatch={hatch} />;
    case "staff": return <Staff hatch={hatch} />;
    case "reports": return <Reports hatch={hatch} />;
    case "settings": return <Settings hatch={hatch} />;
  }
}

export function SchoolIllustration({ scene = "campus", className = "", label }: {
  scene?: SchoolScene; className?: string; label?: string;
}) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const hatchId = `hatch-${id}`;
  const stippleId = `stipple-${id}`;
  const edgeId = `edge-${id}`;
  return <svg className={className} viewBox="0 0 640 380" xmlns="http://www.w3.org/2000/svg"
    role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}
    fill="none" stroke={p.ink} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <defs>
      <pattern id={hatchId} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(24)">
        <path d="M0 0v6" stroke={p.deep} strokeWidth="1.5" />
      </pattern>
      <pattern id={stippleId} width="17" height="15" patternUnits="userSpaceOnUse" stroke="none">
        {[[2, 3], [8, 1], [13, 6], [5, 9], [11, 13], [16, 11], [2, 14]].map(([x, y]) =>
          <circle key={`${x}-${y}`} cx={x} cy={y} r=".55" fill={p.deep} />)}
      </pattern>
      <filter id={edgeId} x="-3%" y="-3%" width="106%" height="106%">
        <feTurbulence type="fractalNoise" baseFrequency=".085" numOctaves="2" seed="4" result="paperEdge" />
        <feDisplacementMap in="SourceGraphic" in2="paperEdge" scale="1.5" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </defs>
    <g filter={`url(#${edgeId})`}><SceneArt scene={scene} hatch={`url(#${hatchId})`} /></g>
  </svg>;
}
