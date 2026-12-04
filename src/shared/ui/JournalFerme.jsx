// Journal illisible : détection du refus de la base, et panneau qui l'explique.
import { useEffect, useState } from 'react'
import { ShieldAlert, ExternalLink } from 'lucide-react'
import { getOne } from '../../core/db'

// Quand la base refuse la lecture, l'écoute en temps réel ne répond jamais : l'écran resterait sur
// « Chargement… ». On interroge une seule entrée (inexistante, donc presque rien à télécharger).
export function useJournalRefuse(nbEvenements) {
  const [refuse, setRefuse] = useState(false)
  useEffect(() => {
    if (nbEvenements) { setRefuse(false); return }
    let monte = true
    getOne('audit_global', 'test_lecture').then(() => monte && setRefuse(false)).catch(() => monte && setRefuse(true))
    return () => { monte = false }
  }, [nbEvenements])
  return refuse
}

// types : [{ id, label, color, icone }], pour montrer ce qu'on trouvera dans le journal.
export default function JournalFerme({ chemin, types = [] }) {
  const surCetOrdinateur = ['localhost', '127.0.0.1'].includes(window.location.hostname)
  return (
    <section role="alert" className="overflow-hidden rounded-3xl border border-amber-200 bg-gradient-to-b from-amber-50 to-white p-5 text-center shadow-sm dark:border-amber-500/30 dark:from-amber-500/10 dark:to-transparent">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-500 text-white shadow-[0_10px_20px_-8px_#d97706]">
        <ShieldAlert size={26} aria-hidden="true" />
      </span>
      <h3 className="mt-3 text-base font-extrabold text-gray-900 dark:text-gray-100">
        {surCetOrdinateur ? 'Le journal ne s’ouvre pas sur cet ordinateur' : 'La base a refusé la lecture du journal'}
      </h3>
      <p className="mx-auto mt-1 max-w-sm text-xs text-gray-600 dark:text-gray-300">
        {surCetOrdinateur
          ? 'Rien n’est effacé. La base protège le journal et ne reconnaît pas la connexion de cette version d’essai.'
          : 'Déconnectez-vous puis reconnectez-vous. Si cela continue, vérifiez le rôle du compte.'}
      </p>
      {surCetOrdinateur && (
        <a href={`https://app.latermitiere.com${chemin}`} target="_blank" rel="noopener noreferrer"
          className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-md hover:bg-amber-700">
          <ExternalLink size={14} aria-hidden="true" /> Ouvrir l’application en ligne
        </a>
      )}
      {types.length > 0 && (
        <ul className="mt-4 flex flex-wrap justify-center gap-1.5 border-t border-amber-100 pt-3 dark:border-white/10" aria-label="Ce que contient le journal">
          {types.map((t) => (
            <li key={t.id} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold" style={{ background: `${t.color}14`, color: t.color }}>
              <t.icone size={12} aria-hidden="true" /> {t.label}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
