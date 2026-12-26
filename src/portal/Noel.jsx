// Touche de Noël de la page de connexion : des flocons tombent et quelques icônes festives dérivent dans le fond.
// Tout s'affiche et disparaît tout seul selon la date : actif en décembre et le 1er janvier, puis plus rien après,
// sans toucher au reste de la page. Coupé si l'appareil demande moins d'animations ou si la préférence « sans animations » est active.
import { Snowflake, Gift, TreePine, Bell, Star } from 'lucide-react'
import './noel.css'

const ROUGE = '#BC3C31'

// Période de Noël : tout le mois de décembre (mois 11) et le 1er janvier (mois 0, jour 1). Prend fin le 1er janvier : rien à partir du 2.
export const estPeriodeNoel = (d = new Date()) => {
  const mois = d.getMonth()
  // Décembre seulement : les décorations de Noël disparaissent le 1er janvier.
  return mois === 11
}

const animationsCoupees = () => {
  try {
    return document.documentElement.classList.contains('sans-animations')
      || window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch { return false }
}

// Positions et durées fixes (pseudo-aléatoire déterministe) : le rendu reste stable, sans recalcul à chaque image.
const FLOCONS = Array.from({ length: 18 }, (_, i) => {
  const r = (n) => ((i * 9301 + n * 49297) % 233280) / 233280
  return {
    gauche: `${(r(1) * 100).toFixed(1)}%`,
    taille: 8 + Math.round(r(2) * 12),
    duree: 9 + Math.round(r(3) * 9),
    retard: `-${(r(4) * 12).toFixed(1)}s`,
    derive: `${Math.round(r(5) * 44 - 22)}px`,
    opacite: (0.4 + r(6) * 0.5).toFixed(2)
  }
})

// Icônes festives glissées parmi les flocons, chacune avec sa couleur.
const ICONES = [
  { I: Gift, c: ROUGE },
  { I: TreePine, c: '#059669' },
  { I: Bell, c: '#d97706' },
  { I: Star, c: '#f59e0b' }
]

// Rideau de flocons. Par défaut il se cale sur un parent en position relative (page de connexion).
// Avec `fixe`, il couvre tout l'écran (position fixe) : utilisé une seule fois dans la coque pour toute la plateforme.
// Ne gêne jamais les clics (pointer-events-none) et se place sous les fenêtres et menus (z-30).
export function Neige({ fixe = false }) {
  if (animationsCoupees()) return null
  const cadre = fixe
    ? 'pointer-events-none fixed inset-0 z-30 overflow-hidden'
    : 'pointer-events-none absolute inset-0 overflow-hidden'
  return (
    <div aria-hidden="true" className={cadre}>
      <style>{`
        @keyframes noel-tombe {
          0% { transform: translate3d(0, -12%, 0) rotate(0deg); }
          100% { transform: translate3d(var(--derive), 112vh, 0) rotate(300deg); }
        }
        .noel-floc { position: absolute; top: 0; will-change: transform; animation: noel-tombe linear infinite; }
        @media (prefers-reduced-motion: reduce) { .noel-floc { display: none; } }
      `}</style>
      {FLOCONS.map((f, i) => {
        const festif = i % 6 === 2
        const ico = ICONES[(i / 6 | 0) % ICONES.length]
        const I = festif ? ico.I : Snowflake
        return (
          <I key={i} size={festif ? f.taille + 5 : f.taille} strokeWidth={festif ? 1.8 : 1.6}
            className="noel-floc"
            style={{
              left: f.gauche,
              color: festif ? ico.c : '#5aa0e0',
              opacity: f.opacite,
              animationDuration: `${f.duree}s`,
              animationDelay: f.retard,
              '--derive': f.derive
            }} />
        )
      })}
    </div>
  )
}


