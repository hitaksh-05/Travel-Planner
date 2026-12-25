/*
 * The site's own drawings of places, in layers from far to near. They stand where
 * there is no photo, and give the first screen its depth. They decorate only.
 */
import type { ReactNode } from 'react';

type Scene = 'rome' | 'tokyo' | 'paris' | 'domes' | 'towers' | 'peaks' | 'coast';

const SCENES: Record<string, Scene> = {
  rome: 'rome', tokyo: 'tokyo', paris: 'paris',
  venice: 'domes', florence: 'domes', istanbul: 'domes', jaipur: 'domes', jodhpur: 'domes', udaipur: 'domes', agra: 'domes', delhi: 'domes', 'abu-dhabi': 'domes',
  london: 'towers', newyork: 'towers', dubai: 'towers', singapore: 'towers', sydney: 'towers', bangkok: 'domes', barcelona: 'towers', amsterdam: 'towers', osaka: 'towers', kyoto: 'tokyo',
  munnar: 'peaks', shimla: 'peaks', manali: 'peaks', solang: 'peaks', guwahati: 'peaks', shillong: 'peaks', cherrapunji: 'peaks',
};
export const sceneOf = (cityKey: string): Scene => SCENES[cityKey] ?? 'coast';

export type Layer = 'far' | 'middle' | 'near';

const FAR = 'var(--art-far)';
const MID = 'var(--art-middle)';
const NEAR = 'var(--art-near)';
const LIT = 'var(--art-light)';

const range = (count: number) => Array.from({ length: count }, (_, i) => i);
const arch = (x: number, y: number, width: number, height: number) =>
  `M${x} ${y + height}V${y + width / 2}a${width / 2} ${width / 2} 0 0 1 ${width} 0V${y + height}Z`;
const dome = (x: number, base: number, r: number) =>
  `M${x - r} ${base}v${-r * 0.5}C${x - r} ${base - r * 1.6} ${x - r * 0.15} ${base - r * 1.4} ${x} ${base - r * 2}C${x + r * 0.15} ${base - r * 1.4} ${x + r} ${base - r * 1.6} ${x + r} ${base - r * 0.5}V${base}Z`;
const cypress = (x: number, base: number, h: number) => (
  <path key={`c${x}`} d={`M${x} ${base - h}C${x + h * 0.16} ${base - h * 0.6} ${x + h * 0.14} ${base - h * 0.1} ${x} ${base}C${x - h * 0.14} ${base - h * 0.1} ${x - h * 0.16} ${base - h * 0.6} ${x} ${base - h}Z`} />
);
const pine = (x: number, base: number, h: number) => (
  <g key={`p${x}`}>
    <path d={`M${x - 4} ${base}L${x - 2} ${base - h}h4L${x + 4} ${base}Z`} />
    <ellipse cx={x} cy={base - h} rx={h * 0.55} ry={h * 0.2} />
    <ellipse cx={x + h * 0.15} cy={base - h * 1.12} rx={h * 0.35} ry={h * 0.14} />
  </g>
);
const bush = (x: number, base: number, r: number) => (
  <g key={`b${x}`}>
    <circle cx={x} cy={base - r} r={r} />
    <circle cx={x - r * 0.8} cy={base - r * 0.5} r={r * 0.7} />
    <circle cx={x + r * 0.8} cy={base - r * 0.5} r={r * 0.7} />
  </g>
);
const palm = (x: number, base: number, h: number) => (
  <g key={`m${x}`}>
    <path d={`M${x - 6} ${base}Q${x - 2} ${base - h * 0.6} ${x + 14} ${base - h}l6 3Q${x + 8} ${base - h * 0.5} ${x + 6} ${base}Z`} />
    {[-160, -125, -55, -15, 25].map((angle) => (
      <path key={angle} transform={`translate(${x + 17} ${base - h}) rotate(${angle})`} d={`M0 0Q${h * 0.3} ${-h * 0.16} ${h * 0.55} ${h * 0.08}Q${h * 0.3} ${-h * 0.02} 0 6Z`} />
    ))}
  </g>
);
/** It reaches past both edges, for where the drawing is narrower than the screen. */
const ground = (top: number) => `M-900 600V${top}H0Q300 ${top - 24} 600 ${top}T1200 ${top - 6}H2100V600Z`;
const hills = 'M0 600V430Q130 360 270 410T560 390Q700 330 860 400T1200 380V600Z';

const ART: Record<Scene, Record<Layer, ReactNode>> = {
  rome: {
    far: (
      <>
        <path fill={FAR} d={hills} />
        <path fill={FAR} d={`${dome(235, 385, 52)}M200 385h70v60h-70Z`} />
      </>
    ),
    middle: (
      <g fill={MID}>
        {/* The Colosseum, broken on one side */}
        <path d="M360 500V250Q600 205 800 232V292H838V500Z" />
        <g fill={LIT}>
          {range(11).map((i) => <path key={i} d={arch(378 + i * 40, 262 - (i > 1 && i < 9 ? 8 : 0), 22, 42)} />)}
          {range(12).map((i) => <path key={i} d={arch(374 + i * 38, 332, 24, 55)} />)}
          {range(12).map((i) => <path key={i} d={arch(372 + i * 38, 412, 28, 72)} />)}
        </g>
        <path d="M355 318h487v10H355ZM355 398h487v10H355Z" />
        <path d={ground(492)} />
      </g>
    ),
    near: (
      <g fill={NEAR}>
        {pine(120, 545, 150)}
        {pine(1040, 540, 185)}
        {cypress(228, 545, 190)}
        {cypress(262, 548, 130)}
        {cypress(935, 545, 160)}
        {bush(335, 552, 26)}
        {bush(880, 550, 32)}
        <path d={ground(538)} />
      </g>
    ),
  },
  tokyo: {
    far: (
      <>
        <path fill={FAR} d="M140 600V470L520 170Q560 148 600 160Q640 148 680 172L1070 470V600Z" />
        <path fill={LIT} d="M520 170Q560 148 600 160Q640 148 680 172L752 227l-34-10-24 34-38-38-30 40-34-42-34 30-26-26-52 20Z" />
      </>
    ),
    middle: (
      <g fill={MID}>
        {/* A pagoda */}
        <path d="M447 122h6v70h-6Z" />
        {range(5).map((i) => (
          <path key={i} d={`M${450 - 34 - i * 11} ${230 + i * 55}Q450 ${206 + i * 55} ${450 + 34 + i * 11} ${230 + i * 55}l14 -12q-6 26 -26 28h${-44 - i * 22}q-20 -2 -26 -28ZM${450 - 20 - i * 6} ${244 + i * 55}h${40 + i * 12}v34h${-40 - i * 12}Z`} />
        ))}
        {/* A lattice tower */}
        <path fill="none" stroke={MID} strokeWidth="7" d="M790 500L822 110L854 500M822 60V110M798 410H846M806 320H838M812 230H832M798 410L838 320M846 410L806 320M806 320L832 230M838 320L812 230" />
        <path d="M800 300h44v18h-44Z" />
        <path d={ground(492)} />
      </g>
    ),
    near: (
      <g fill={NEAR}>
        {bush(150, 545, 70)}
        {bush(285, 548, 42)}
        {bush(915, 548, 48)}
        {bush(1060, 542, 78)}
        <path d="M530 540l20-34h100l20 34Z M640 545l16-24h82l16 24Z" />
        <path d={ground(538)} />
      </g>
    ),
  },
  paris: {
    far: (
      <path
        fill={FAR}
        d="M0 600V420h90v-35h60v35h70v-20l30-22 30 22v30h120v-50h40v-18h30v68h90v-30h80v-20h60v50h110v-44l36-20 36 20v34h90v-40h50v40h208V600Z"
      />
    ),
    middle: (
      <g fill={MID}>
        {/* The Eiffel Tower */}
        <path d="M597 40h6v56h-6ZM586 96h28l6 130h-40ZM566 226h68v14h-68ZM574 240h52q14 92 46 140h-144q32-48 46-140ZM500 380h200v18h-200ZM516 398h52q-24 62-48 100h-74q46-40 70-100ZM632 398h52q24 60 70 100h-74q-24-38-48-100ZM566 398h68v10q-34-2-68 0Z" />
        <path fill="none" stroke={MID} strokeWidth="8" d="M520 498Q600 370 680 498" />
        <path d={ground(492)} />
      </g>
    ),
    near: (
      <g fill={NEAR}>
        {[40, 190, 880, 1030].map((x, i) => (
          <g key={x}>
            <path d={`M${x} 600V${470 - (i % 2) * 26}l18-34h94l18 34V600Z`} />
            <g fill={LIT}>{range(3).map((w) => <path key={w} d={arch(x + 22 + w * 34, 486 - (i % 2) * 26, 14, 26)} />)}</g>
          </g>
        ))}
        {bush(350, 545, 34)}
        {bush(412, 546, 24)}
        {bush(790, 546, 24)}
        {bush(850, 545, 36)}
        <path d={ground(538)} />
      </g>
    ),
  },
  domes: {
    far: <path fill={FAR} d={hills} />,
    middle: (
      <g fill={MID}>
        <path d={`${dome(600, 340, 105)}${dome(445, 400, 55)}${dome(755, 400, 55)}M465 340h270v160H465ZM390 400h420v100H390Z`} />
        {[345, 855].map((x) => <path key={x} d={`M${x - 11} 500V240h22v260Z${dome(x, 240, 17)}`} />)}
        <g fill={LIT}>
          <path d={arch(560, 385, 80, 112)} />
          {[420, 488, 682, 750].map((x) => <path key={x} d={arch(x, 425, 30, 60)} />)}
        </g>
        <path d={ground(492)} />
      </g>
    ),
    near: (
      <g fill={NEAR}>
        {cypress(180, 548, 150)}
        {cypress(235, 548, 110)}
        {cypress(965, 548, 110)}
        {cypress(1020, 548, 150)}
        {bush(300, 550, 28)}
        {bush(900, 550, 28)}
        <path d={ground(538)} />
      </g>
    ),
  },
  towers: {
    far: <path fill={FAR} d="M60 600V380h70v60h50V300h60v130h40v-60h80v80h60V260h40v-30h20v30h40v190h70V340h90v100h60V290l50-30v180h50v-70h80v60h60V330h60v270Z" />,
    middle: (
      <g fill={MID}>
        <path d="M370 500V290h80v210ZM470 500V190l40-40 40 40v310ZM575 500V120h12V60h6v60h12v380ZM640 500V250h90v250ZM750 500V330h70v170Z" />
        <g fill={LIT}>
          {[388, 418, 492, 522, 660, 700, 772].map((x) => range(6).map((i) => <path key={`${x}-${i}`} d={`M${x} ${340 + i * 24}h9v12h-9Z`} />))}
        </g>
        <path d={ground(492)} />
      </g>
    ),
    near: (
      <g fill={NEAR}>
        {bush(180, 548, 36)}
        {bush(260, 550, 24)}
        {bush(940, 550, 24)}
        {bush(1030, 548, 40)}
        <path d={ground(538)} />
      </g>
    ),
  },
  peaks: {
    far: <path fill={FAR} d="M0 600V420L220 230 380 390 560 170 780 410 940 260 1200 450V600Z" />,
    middle: (
      <g fill={MID}>
        <path d="M0 600V500L330 300 520 470 690 340 960 500 1200 420V600Z" />
        <path fill={LIT} d="M330 300l60 54-34-6-22 22-26-24-36 14ZM690 340l66 40-38-4-20 20-24-24-28 8Z" />
      </g>
    ),
    near: (
      <g fill={NEAR}>
        {[90, 150, 215, 330, 870, 960, 1030, 1110].map((x, i) => cypress(x, 552, 100 + (i % 3) * 36))}
        <path d={ground(538)} />
      </g>
    ),
  },
  coast: {
    far: <path fill={FAR} d="M0 600V455Q180 330 340 440T520 455H1200V600Z" />,
    middle: (
      <g fill={MID}>
        <path d="M0 462H1200V600H0Z" />
        <path fill="none" stroke={LIT} strokeWidth="5" strokeLinecap="round" d="M420 488h130M620 510h180M300 520h90M520 476h60" />
        <path d="M650 440h120l-22 22h-76ZM706 440V330l62 100Z" />
      </g>
    ),
    near: (
      <g fill={NEAR}>
        {palm(380, 555, 300)}
        {palm(290, 560, 210)}
        {palm(880, 558, 240)}
        {bush(200, 560, 40)}
        {bush(960, 560, 48)}
        <path d={ground(545)} />
      </g>
    ),
  },
};

/** One layer of a place, filling its box from the bottom. */
export function ArtLayer({ scene, layer, className = '' }: { scene: Scene; layer: Layer; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 1200 600" preserveAspectRatio="xMidYMax slice" className={`art art-${scene} ${className}`}>
      {ART[scene][layer]}
    </svg>
  );
}

/** All layers under a sky, as a small picture. */
export function CityArt({ cityKey }: { cityKey: string }) {
  const scene = sceneOf(cityKey);
  return (
    <span aria-hidden className={`art-sky art-${scene}`}>
      <span className="art-sun" />
      {(['far', 'middle', 'near'] as const).map((layer) => <ArtLayer key={layer} scene={scene} layer={layer} />)}
    </span>
  );
}
