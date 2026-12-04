// Bouton « Activer les notifications » d'une demande d'accès en attente : l'appareil sera prévenu dès la validation.
import { useState } from 'react'
import { BellRing, CheckCircle2, Loader2 } from 'lucide-react'
import { autoriserNotificationDemande, lireDemande, peutProposerNotification } from '../core/acces'

export default function BoutonPrevenezMoi() {
  const [etat, setEtat] = useState(() => (lireDemande()?.abonne ? 'ok' : peutProposerNotification() ? 'proposer' : 'impossible'))

  async function autoriser() {
    setEtat('encours')
    setEtat((await autoriserNotificationDemande()) ? 'ok' : 'echec')
  }

  if (etat === 'ok') {
    return (
      <p role="status" className="flex items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-3.5 py-2.5 text-sm font-bold text-emerald-700">
        <CheckCircle2 size={17} aria-hidden="true" className="shrink-0" />Vous recevrez un message dès l'acceptation.
      </p>
    )
  }
  if (etat === 'impossible' || etat === 'echec') {
    return <p role="status" className="text-xs font-semibold text-gray-500">Notifications indisponibles ici : revenez sur cette page pour voir la réponse.</p>
  }
  return (
    <div className="space-y-2">
    <p className="text-sm font-bold text-gray-700">Activez les notifications pour recevoir un message dès l'acceptation.</p>
    <button type="button" onClick={autoriser} disabled={etat === 'encours'}
      className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/40 py-3 text-sm font-extrabold text-white shadow-[0_14px_26px_-12px_rgba(188,60,49,0.8),inset_0_1px_0_rgba(255,255,255,0.45)] transition-transform enabled:hover:-translate-y-0.5 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#BC3C31]/30"
      style={{ background: 'linear-gradient(135deg, #d4574b 0%, #BC3C31 50%, #8f2a21 100%)' }}>
      {etat === 'encours' ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : <BellRing size={17} aria-hidden="true" />}
      Activer les notifications
    </button>
    </div>
  )
}
