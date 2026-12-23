// Attente des données comptables. On n'affiche jamais de chiffres partiels : si la base refuse une lecture ou si la
// connexion est trop lente, on l'explique et on propose de réessayer.
import { useEffect, useState } from 'react'
import { useLecturesStore } from '../../core/lectures'
import Button from '../../shared/ui/Button'

const DELAI_LENT_MS = 12000
const COLLECTIONS_COMPTA = /^(compta_|treso_|agro_factures$|depense_)/

export default function ChargementCompta() {
  const refusees = useLecturesStore((s) => s.refusees)
  const [lent, setLent] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setLent(true), DELAI_LENT_MS)
    return () => clearTimeout(t)
  }, [])

  const refus = Object.keys(refusees).filter((n) => COLLECTIONS_COMPTA.test(n))
  if (!refus.length && !lent) {
    return <div className="py-16 text-center text-gray-400">Chargement de la comptabilité…</div>
  }
  return (
    <div className="mx-auto max-w-md space-y-3 px-4 py-16 text-center text-sm text-gray-600">
      <p className="text-base font-bold text-gray-800">
        {refus.length ? 'La base a refusé la lecture des données' : 'Le chargement est plus long que prévu'}
      </p>
      <p>
        {refus.length
          ? `Déconnectez-vous puis reconnectez-vous. Si le message revient, prévenez l'administration (${refus.join(', ')}).`
          : 'La connexion semble lente. Les données continuent d\'arriver, vous pouvez patienter ou réessayer.'}
      </p>
      <Button variant="outline" onClick={() => window.location.reload()}>Réessayer</Button>
    </div>
  )
}
