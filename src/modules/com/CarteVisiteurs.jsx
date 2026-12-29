// Carte 2D des visiteurs en direct (MAXI COM) : une carte du monde en pointillés
// (librairie « dotted-map », hors-ligne) avec un point coloré par pays où il y a des
// visiteurs ACTIFS maintenant. Alternative au globe pour qui préfère une vue à plat.
// La librairie est chargée à la demande (seulement quand on ouvre l'onglet Carte).
// Prop : pays = [{ code (ISO2), pays, actifs }].
import { useEffect, useState } from 'react'
import { CENTROIDES } from './paysCentroides'
import { COULEUR_COM } from './data'

export default function CarteVisiteurs({ pays = [] }) {
  const [svg, setSvg] = useState('')
  const [erreur, setErreur] = useState(false)

  useEffect(() => {
    let annule = false
    ;(async () => {
      try {
        const DottedMap = (await import('dotted-map')).default
        const map = new DottedMap({ height: 54, grid: 'diagonal' })
        const max = Math.max(1, ...pays.map((p) => p.actifs || 0))
        pays.forEach((p) => {
          const c = CENTROIDES[String(p.code || '').toUpperCase()]
          if (!c) return
          map.addPin({ lat: c[0], lng: c[1], svgOptions: { color: COULEUR_COM, radius: 0.55 + 0.6 * ((p.actifs || 0) / max) } })
        })
        const out = map.getSVG({ radius: 0.22, color: '#CBD5E1', shape: 'circle', backgroundColor: 'transparent' })
        if (!annule) { setSvg(out); setErreur(false) }
      } catch {
        if (!annule) setErreur(true)
      }
    })()
    return () => { annule = true }
  }, [pays])

  if (erreur) {
    return <p className="rounded-2xl bg-gray-50 px-3 py-6 text-center text-sm text-gray-400">Carte indisponible.</p>
  }

  return (
    <div
      className="mx-auto w-full max-w-[560px] [&>svg]:h-auto [&>svg]:w-full"
      aria-label="Carte des visiteurs en direct"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}
