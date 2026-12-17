// Dessins des étapes d'un chantier (stade 0 à 4) : fondation, murs en briques, toiture, finitions, maison remise.
// Même lumière que les autres dessins du tableau de bord (en haut à gauche).
import { useId } from 'react'

function Terrain({ u }) {
  return (
    <g>
      <ellipse cx="60" cy="108" rx="50" ry="5" fill="#000" opacity=".12" />
      <path d="M6 104C20 98 100 98 114 104L114 110L6 110Z" fill={`url(#${u}g)`} />
      <path d="M14 104l6-1M30 106l5 .6M86 105l7-.8M100 106l5 .4" stroke="#7a5a37" strokeWidth="1" strokeLinecap="round" opacity=".6" />
    </g>
  )
}

function Fondation({ u }) {
  return (
    <g>
      {/* Dalle en béton vue de trois quarts, fers en attente aux angles, cordeau d'implantation */}
      <path d="M22 92L98 92L106 86L30 86Z" fill="#e3e6ea" />
      <path d="M22 92L98 92L98 100L22 100Z" fill={`url(#${u}b)`} />
      <path d="M98 92L106 86L106 94L98 100Z" fill="#8f979f" />
      {[26, 60, 94].map((x) => <path key={x} d={`M${x} 92V72M${x + 3} 92V74`} stroke="#5b4a3c" strokeWidth="1.4" strokeLinecap="round" />)}
      <path d="M12 98V78M110 96V76" stroke="#b07b45" strokeWidth="2" strokeLinecap="round" />
      <path d="M12 80L110 78" stroke="#e85d3a" strokeWidth=".8" />
    </g>
  )
}

function Murs({ u, hauteur, peints }) {
  const haut = 92 - hauteur
  return (
    <g>
      <path d="M22 92L98 92L106 86L30 86Z" fill="#d5d9de" />
      <rect x="26" y={haut} width="68" height={hauteur} fill={peints ? `url(#${u}p)` : `url(#${u}r)`} />
      <path d={`M94 ${haut}L102 ${haut - 6}L102 86L94 92Z`} fill={peints ? '#d6c29a' : '#9b4527'} />
      {!peints && Array.from({ length: Math.floor(hauteur / 6) }, (_, i) => (
        <g key={i} stroke="#f3d2b8" strokeWidth=".6" opacity=".7">
          <path d={`M26 ${92 - i * 6}H94`} />
          {Array.from({ length: 6 }, (_, j) => <path key={j} d={`M${30 + j * 12 + (i % 2) * 6} ${92 - i * 6}v-6`} />)}
        </g>
      ))}
      {/* Ouvertures : porte et fenêtre */}
      <rect x="40" y="66" width="13" height="26" rx="1" fill={peints ? `url(#${u}w)` : '#3b2a22'} />
      {hauteur > 34 && <rect x="64" y="62" width="18" height="14" rx="1" fill={peints ? `url(#${u}v)` : '#3b2a22'} />}
      {peints && hauteur > 34 && <path d="M73 62v14M64 69h18" stroke="#fff" strokeWidth="1" opacity=".8" />}
      {peints && <circle cx="50.5" cy="80" r="1" fill="#f2c94c" />}
    </g>
  )
}

function Toit({ u }) {
  return (
    <g>
      <path d="M16 52L60 28L104 52L110 47L66 22L60 24Z" fill="#7f8a95" />
      <path d="M16 52L60 28L104 52Z" fill={`url(#${u}t)`} />
      {[30, 40, 50, 60, 70, 80, 90].map((x) => <path key={x} d={`M${x} ${52 - Math.abs(60 - x) * 0}L60 28`} stroke="#9aa6b2" strokeWidth=".6" opacity=".7" />)}
      <path d="M14 53H106" stroke="#56606a" strokeWidth="2" strokeLinecap="round" />
    </g>
  )
}

function Jardin() {
  return (
    <g>
      <circle cx="16" cy="96" r="8" fill="#3f9c3a" /><circle cx="22" cy="92" r="7" fill="#5cb84a" /><circle cx="12" cy="92" r="5" fill="#7fd36a" />
      <circle cx="106" cy="97" r="7" fill="#3f9c3a" /><circle cx="101" cy="93" r="5.5" fill="#6cc655" />
      <path d="M46 100L42 108M48 100L50 108" stroke="#d8c3a0" strokeWidth="2" strokeLinecap="round" opacity=".8" />
      {/* Clé remise au client */}
      <g transform="translate(86 14)">
        <circle r="9" fill="#fff" opacity=".9" />
        <circle cx="-2.5" cy="-1" r="3.2" fill="none" stroke="#d9a21b" strokeWidth="2" />
        <path d="M0.5 0.5L6 6M3.6 3.6l1.8-1.8M5.2 5.2l1.6-1.6" stroke="#d9a21b" strokeWidth="2" strokeLinecap="round" />
      </g>
    </g>
  )
}

// `stade` : 0 fondation, 1 murs en cours, 2 toiture, 3 finitions (peinture, menuiseries), 4 maison remise.
export default function ChantierDessin({ stade, className = '', titre }) {
  const u = `b${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  return (
    <svg viewBox="4 6 112 108" className={className} role={titre ? 'img' : undefined} aria-label={titre} aria-hidden={titre ? undefined : 'true'}>
      <defs>
        <linearGradient id={`${u}g`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#caa576" /><stop offset="1" stopColor="#8c6a45" /></linearGradient>
        <linearGradient id={`${u}b`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#c9ced4" /><stop offset="1" stopColor="#9aa1a8" /></linearGradient>
        <linearGradient id={`${u}r`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#e08a5a" /><stop offset="1" stopColor="#b2502e" /></linearGradient>
        <linearGradient id={`${u}p`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff8ea" /><stop offset="1" stopColor="#ead7b2" /></linearGradient>
        <linearGradient id={`${u}t`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#eef2f5" /><stop offset=".5" stopColor="#b8c2cc" /><stop offset="1" stopColor="#8794a1" /></linearGradient>
        <linearGradient id={`${u}w`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#a8693a" /><stop offset="1" stopColor="#6e3f1e" /></linearGradient>
        <linearGradient id={`${u}v`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#d8f0ff" /><stop offset="1" stopColor="#6fb4e0" /></linearGradient>
      </defs>
      <Terrain u={u} />
      {stade <= 0 ? <Fondation u={u} /> : <Murs u={u} hauteur={stade === 1 ? 30 : 40} peints={stade >= 3} />}
      {stade >= 2 && <Toit u={u} />}
      {stade >= 4 && <Jardin />}
    </svg>
  )
}
