// Fiche d'un projet d'élevage : choix des espèces MAXI-AGRO qui forment la bande.
// Le tableau de bord du projet lit ensuite la saisie journalière et les factures de ces espèces.
import { useMemo } from 'react'
import { Check } from 'lucide-react'
import { useEspecesAgro } from './useEspecesAgro'

const sansAccent = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
// Mots du nom du projet assez parlants pour reconnaître une espèce (« goliath », « pintade »…), au singulier.
const motsDe = (texte) => sansAccent(texte).split(/[^a-z]+/).filter((m) => m.length >= 4 && !['elevage', 'projet', 'ferme', 'bande'].includes(m)).map((m) => m.replace(/s$/, ''))

export default function ChoixEspecesAgro({ value = [], onChange, nomProjet = '' }) {
  const especes = useEspecesAgro()
  // Les espèces qui ressemblent au nom du projet passent en tête, sous « Suggérées ».
  const parCategorie = useMemo(() => {
    const mots = motsDe(nomProjet)
    const suggerees = especes.filter((e) => mots.some((m) => sansAccent(e.nom).includes(m)))
    const map = {}
    especes.forEach((e) => { (map[e.cat || 'AUTRES'] ||= []).push(e) })
    return [...(suggerees.length ? [['Suggérées', suggerees]] : []), ...Object.entries(map)]
  }, [especes, nomProjet])
  const choisi = new Set(value)
  const basculer = (id) => onChange(choisi.has(id) ? value.filter((v) => v !== id) : [...value, id])

  return (
    <fieldset className="rounded-xl border border-green-200 bg-green-50 p-3">
      <legend className="px-1 text-xs font-bold text-green-800">Espèces suivies dans MAXI-AGRO</legend>
      <p className="mb-2 text-[11px] text-gray-600">
        Le tableau de bord du projet comptera les arrivées, les décès et les ventes de ces espèces, à partir de la date de début.
      </p>
      <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
        {parCategorie.map(([cat, liste]) => (
          <div key={cat}>
            <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-gray-500">{cat}</p>
            <div className="flex flex-wrap gap-1.5">
              {liste.map((e) => {
                // Une espèce suggérée apparaît aussi dans sa catégorie : clé distincte.
                const actif = choisi.has(e.id)
                return (
                  <button key={`${cat}-${e.id}`} type="button" onClick={() => basculer(e.id)} aria-pressed={actif}
                    className={`inline-flex min-h-[32px] items-center gap-1 rounded-full border px-2.5 text-xs font-semibold transition-colors ${actif ? 'border-green-600 bg-green-600 text-white' : 'border-green-200 bg-white text-gray-700 hover:border-green-400'}`}>
                    {actif && <Check size={12} aria-hidden="true" />}{e.nom}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      {value.length === 0 && <p className="mt-2 text-[11px] font-semibold text-amber-700">Aucune espèce choisie : le suivi de la bande restera vide.</p>}
    </fieldset>
  )
}
