// Dessins du cycle d'élevage : l'œuf, le poussin, puis la volaille qui grandit (stade 0 à 4).
// Lumière venant d'en haut à gauche : dégradés, plumes du poitrail, camail, faucilles de la queue, pattes écaillées.
import { useId } from 'react'

const ADULTES = {
  2: { k: 0.72, corps: ['#f4d688', '#d9a54e', '#a86f2c'], cou: ['#f7e09a', '#d6a24a'], queue: ['#b07a3a', '#7a4f22'], queueK: 0.45, crete: 0.35, aile: ['#e3b866', '#b9843d'] },
  3: { k: 0.86, corps: ['#cf9152', '#9c5a2c', '#6b3818'], cou: ['#e8b566', '#a8642c'], queue: ['#3f5a45', '#16201a'], queueK: 0.75, crete: 0.75, aile: ['#8f532a', '#5a3018'] },
  4: { k: 1, corps: ['#b86f3e', '#7c3f1e', '#4f2510'], cou: ['#eaad5c', '#9c5524'], queue: ['#33553f', '#0f1712'], queueK: 1, crete: 1, aile: ['#6e3b1d', '#3b1d0c'] }
}

function Sol() {
  return (
    <g>
      <ellipse cx="58" cy="105" rx="36" ry="4.5" fill="#000" opacity=".14" />
      <path d="M20 107l8-1.2M35 109l7 .8M72 108l9-1M88 105.5l7 .9M52 110l6-.6" stroke="#d8b46a" strokeWidth="1.4" strokeLinecap="round" opacity=".8" />
    </g>
  )
}

function Oeuf({ u }) {
  return (
    <>
      <defs>
        <radialGradient id={`${u}o`} cx=".36" cy=".3" r=".75">
          <stop offset="0" stopColor="#fffdf6" /><stop offset=".55" stopColor="#f0dfbf" /><stop offset="1" stopColor="#c4a273" />
        </radialGradient>
        <linearGradient id={`${u}n`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e0b766" /><stop offset="1" stopColor="#9c7230" /></linearGradient>
      </defs>
      <Sol />
      <path d="M24 84Q60 70 96 84Q94 102 60 104Q26 102 24 84Z" fill={`url(#${u}n)`} />
      <ellipse cx="60" cy="70" rx="19" ry="25" fill={`url(#${u}o)`} />
      <ellipse cx="53" cy="60" rx="5" ry="8" fill="#fff" opacity=".6" />
      <path d="M26 86q12-6 22 1M40 90q14-6 26 1M60 88q14-7 30-1M30 95q16 4 30 0M62 96q14 3 26-3" stroke="#f3d48a" strokeWidth="1.3" fill="none" strokeLinecap="round" />
      <path d="M28 84q10 4 18 0M74 83q8 5 18 1" stroke="#7d5a24" strokeWidth="1.1" fill="none" opacity=".6" />
    </>
  )
}

function Poussin({ u }) {
  return (
    <>
      <defs>
        <radialGradient id={`${u}d`} cx=".35" cy=".3" r=".8">
          <stop offset="0" stopColor="#fff6b8" /><stop offset=".55" stopColor="#f8d043" /><stop offset="1" stopColor="#d4931c" />
        </radialGradient>
      </defs>
      <Sol />
      <g transform="translate(5.8 10.4) scale(.9)">
        <path d="M50 94l-1 10M61 94l1 10M49 104l-5 2M49 104l1 3M49 104l5 1.5M62 104l-4 2M62 104l1 3M62 104l5 1" stroke="#f0a13a" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M33 80q-3-7 2-11q0-8 7-10q4-7 11-5q7-3 12 2q8 0 10 7q5 5 3 11q3 7-2 12q-1 8-9 9q-6 5-13 3q-8 2-12-4q-8-3-9-14z" fill={`url(#${u}d)`} />
        <path d="M44 79q9-9 20-2q-6 11-18 9z" fill="#eab532" />
        <path d="M47 82q6-2 12 0M46 85q6-1 11 1" stroke="#c98d1d" strokeWidth=".9" fill="none" opacity=".7" />
        <circle cx="69" cy="55" r="12.5" fill={`url(#${u}d)`} />
        <path d="M63 43q1-6 4-1q2-6 4 0q3-4 3 2" stroke="#f6c93a" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <ellipse cx="45" cy="70" rx="7" ry="4.5" fill="#fff" opacity=".4" />
        <path d="M80 53l8.5 2.6-8.5 3z" fill="#f49b35" /><path d="M80 56.6l6.5.6-6.5 1.6z" fill="#cf7a1f" />
        <circle cx="72.5" cy="51.5" r="2.6" fill="#161616" /><circle cx="73.3" cy="50.7" r=".8" fill="#fff" />
      </g>
    </>
  )
}

function Volaille({ u, p, pondeuse }) {
  const { k } = p
  const qk = pondeuse ? Math.min(p.queueK, 0.6) : p.queueK
  const ck = pondeuse ? Math.min(p.crete, 0.7) : p.crete
  return (
    <>
      <defs>
        <radialGradient id={`${u}c`} cx=".38" cy=".32" r=".8"><stop offset="0" stopColor={p.corps[0]} /><stop offset=".65" stopColor={p.corps[1]} /><stop offset="1" stopColor={p.corps[2]} /></radialGradient>
        <linearGradient id={`${u}k`} x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stopColor={p.cou[0]} /><stop offset="1" stopColor={p.cou[1]} /></linearGradient>
        <linearGradient id={`${u}q`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={p.queue[0]} /><stop offset="1" stopColor={p.queue[1]} /></linearGradient>
        <linearGradient id={`${u}a`} x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stopColor={p.aile[0]} /><stop offset="1" stopColor={p.aile[1]} /></linearGradient>
        <linearGradient id={`${u}r`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f25a45" /><stop offset="1" stopColor="#a8191b" /></linearGradient>
        <pattern id={`${u}p`} width="7" height="5" patternUnits="userSpaceOnUse"><path d="M0 5Q3.5.6 7 5" stroke={p.corps[2]} strokeWidth=".8" fill="none" /></pattern>
        <clipPath id={`${u}x`}><path d="M30 66C30 48 46 40 62 44C78 48 86 60 82 72C79 85 66 91 52 89C38 87 30 79 30 66Z" /></clipPath>
      </defs>
      <Sol />
      <g transform={`translate(${58 * (1 - k)} ${104 * (1 - k)}) scale(${k})`}>
        <g transform={`translate(40 60) scale(${qk}) translate(-40 -60)`}>
          <path d="M38 64C20 66 8 54 6 36C16 48 26 56 42 58Z" fill={`url(#${u}q)`} opacity=".9" />
          <path d="M38 60C22 56 10 42 12 20C22 34 30 44 44 52Z" fill={`url(#${u}q)`} />
          <path d="M40 56C28 46 26 30 32 16C34 32 40 42 48 50Z" fill={`url(#${u}q)`} />
          <path d="M14 24C16 38 26 48 40 54M33 20C32 32 38 42 46 49" stroke="#fff" strokeWidth="1.1" fill="none" opacity=".18" />
        </g>
        <path d="M53 88l-2 13M63 88l1 13" stroke="#e9b04e" strokeWidth="4" strokeLinecap="round" />
        <path d="M50 92h3.5M50.5 95.5h3M50 99h3M61.5 92h3.5M62 95.5h3M62 99h3" stroke="#b98227" strokeWidth=".7" />
        <path d="M51 101l-7 3.5M51 101l1 4.5M51 101l6 3M64 101l-5 3.5M64 101l1.5 4.5M64 101l7 2.5" stroke="#e1a43f" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M30 66C30 48 46 40 62 44C78 48 86 60 82 72C79 85 66 91 52 89C38 87 30 79 30 66Z" fill={`url(#${u}c)`} />
        <rect x="28" y="40" width="60" height="52" fill={`url(#${u}p)`} clipPath={`url(#${u}x)`} opacity=".5" />
        <path d="M34 76C40 88 62 92 78 80C74 88 62 92 52 90C42 89 36 84 34 76Z" fill={p.corps[2]} opacity=".45" />
        <ellipse cx="44" cy="55" rx="9" ry="4.5" fill="#fff" opacity=".2" transform="rotate(-18 44 55)" />
        <path d="M40 62C48 52 66 52 74 62C72 75 60 81 46 77C39 73 37 67 40 62Z" fill={`url(#${u}a)`} />
        <path d="M46 74C54 74 62 72 70 66M44 70C52 70 60 68 70 62M45 66C52 64 60 62 68 58" stroke={p.aile[1]} strokeWidth="1" fill="none" opacity=".55" />
        <path d="M60 48C58 36 62 24 72 19C81 16 88 22 88 31C88 42 82 52 74 58C70 52 65 49 60 48Z" fill={`url(#${u}k)`} />
        <path d="M70 25C70 35 68 43 63 49M76 28C76 38 74 46 70 53M81 32C81 40 79 47 75 53" stroke={p.cou[1]} strokeWidth=".9" fill="none" opacity=".6" />
        <circle cx="80" cy="26" r="9" fill={`url(#${u}k)`} />
        <g transform={`translate(78 21) scale(${ck}) translate(-78 -21)`}>
          <path d="M70 21C69 15 72 12 74 16C74 9 79 8 79 14C81 8 86 9 85 15C88 13 90 17 87 21C82 22 76 22 70 21Z" fill={`url(#${u}r)`} />
        </g>
        <g transform={`translate(87 33) scale(${ck}) translate(-87 -33)`}>
          <path d="M84 33C83 40 85 44 88 44C91 43 91 37 89 33Z" fill={`url(#${u}r)`} />
        </g>
        <ellipse cx="77" cy="30" rx="2" ry="2.6" fill="#f6e2d3" opacity=".9" />
        <path d="M88 24L97 27.5L88 30Z" fill="#f0b04a" /><path d="M88 27.5L95 28.2L88 30Z" fill="#c98a2c" />
        <circle cx="83" cy="24.5" r="2.3" fill="#e0912a" /><circle cx="83" cy="24.5" r="1.3" fill="#121212" /><circle cx="83.6" cy="23.9" r=".5" fill="#fff" />
      </g>
      {pondeuse && (
        <g>
          <ellipse cx="98" cy="100" rx="6" ry="7.5" fill="#f3e3c6" />
          <ellipse cx="96" cy="97.5" rx="1.8" ry="2.6" fill="#fff" opacity=".7" />
        </g>
      )}
    </>
  )
}

// `stade` : 0 œuf (préparation), 1 poussin, 2 jeune, 3 presque adulte, 4 adulte. `pondeuse` : poule avec son œuf.
export default function PouleDessin({ stade, pondeuse = false, className = '', titre }) {
  const u = `p${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  return (
    <svg viewBox="4 6 104 106" className={className} role={titre ? 'img' : undefined} aria-label={titre} aria-hidden={titre ? undefined : 'true'}>
      {stade <= 0 ? <Oeuf u={u} /> : stade === 1 ? <Poussin u={u} /> : <Volaille u={u} p={ADULTES[Math.min(stade, 4)]} pondeuse={pondeuse && stade === 4} />}
    </svg>
  )
}
