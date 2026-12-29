// Visiteurs en direct (MAXI COM, onglet Analytics) : conteneur qui montre, au choix,
// le globe 3D ou la carte 2D, avec un sélecteur Globe / Carte, le compteur en direct
// et la liste des pays. Données GA4 temps réel (aucune invention).
// Props : pays = [{ code (ISO2), pays, actifs }], actifs = total de visiteurs actifs.
import { useState } from 'react'
import { Activity, Globe2, Map } from 'lucide-react'
import GlobeVisiteurs from './GlobeVisiteurs'
import CarteVisiteurs from './CarteVisiteurs'
import { drapeauPays } from './paysCentroides'
import { COULEUR_COM } from './data'

export default function VisiteursEnDirect({ pays = [], actifs = 0 }) {
  const [vue, setVue] = useState('globe') // 'globe' | 'carte'
  const classement = [...pays].sort((a, b) => (b.actifs || 0) - (a.actifs || 0))

  const onglet = (id, Icone, texte) => {
    const choisi = vue === id
    return (
      <button
        type="button"
        onClick={() => setVue(id)}
        className="flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition"
        style={choisi ? { background: '#fff', color: COULEUR_COM, boxShadow: '0 1px 4px rgba(0,0,0,.14)' } : { color: '#6b7280' }}
      >
        <Icone size={14} />{texte}
      </button>
    )
  }

  return (
    <div className="grid grid-cols-1 items-center gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0">
        <div className="mb-3 flex justify-center">
          <div className="inline-flex rounded-full bg-gray-100 p-1">
            {onglet('globe', Globe2, 'Globe')}
            {onglet('carte', Map, 'Carte')}
          </div>
        </div>
        {vue === 'globe' ? <GlobeVisiteurs pays={pays} /> : <CarteVisiteurs pays={pays} />}
      </div>

      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-gray-500">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-70" style={{ background: COULEUR_COM }} />
            <span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: COULEUR_COM }} />
          </span>
          En direct
        </p>
        <p className="text-4xl font-black leading-none" style={{ color: COULEUR_COM }}>{actifs}</p>
        <p className="mb-3 text-xs text-gray-500">visiteur(s) actif(s) maintenant</p>

        {classement.length === 0 ? (
          <p className="flex items-center gap-2 rounded-2xl bg-gray-50 px-3 py-3 text-sm text-gray-400">
            <Globe2 size={15} /> Aucun visiteur en ligne en ce moment.
          </p>
        ) : (
          <ul className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
            {classement.map((p, i) => (
              <li key={p.code || i} className="flex items-center justify-between gap-2 rounded-xl bg-gray-50 px-3 py-1.5 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="text-base leading-none">{drapeauPays(p.code)}</span>
                  <span className="truncate text-gray-700">{p.pays || '(inconnu)'}</span>
                </span>
                <span className="flex items-center gap-1 font-bold" style={{ color: COULEUR_COM }}>
                  <Activity size={12} />{p.actifs}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
