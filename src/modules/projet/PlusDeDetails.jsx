// Partie repliable d'un formulaire : l'essentiel reste visible, le reste s'ouvre à la demande.
// `ouvertAuDepart` : en modification, tout est affiché. `forcerOuvert` : une saisie refusée ne doit jamais rester cachée.
import { useState } from 'react'
import { ChevronDown } from 'lucide-react'

export default function PlusDeDetails({ contenu, ouvertAuDepart = false, forcerOuvert = false, children }) {
  const [ouvert, setOuvert] = useState(ouvertAuDepart)
  const visible = ouvert || forcerOuvert
  return (
    <div className="space-y-4">
      <button type="button" aria-expanded={visible} onClick={() => setOuvert(!visible)}
        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-dashed border-teal-500/60 bg-white/60 px-4 py-3 text-left transition-colors hover:bg-white/90 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-500/30">
        <span className="min-w-0">
          <span className="block text-sm font-extrabold text-teal-800">{visible ? 'Masquer les détails' : 'Plus de détails'}</span>
          <span className="block text-[11px] text-gray-600">{contenu}</span>
        </span>
        <ChevronDown size={18} className={`shrink-0 text-teal-700 transition-transform ${visible ? 'rotate-180' : ''}`} />
      </button>
      {visible && children}
    </div>
  )
}
