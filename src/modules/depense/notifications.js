// Notifie le bénéficiaire d'un décaissement (cloche + push téléphone réel : notify() envoie le push, un seul).
import { notify } from '../../core/notify'

export async function notifierBeneficiaire(d, secteurLabel) {
  if (!d.beneficiaireUid) return
  const montantTxt = `${Number(d.montant).toLocaleString('fr-FR')} FCFA`
  const corps = `${montantTxt} (${secteurLabel})${d.description ? ' : ' + d.description : ''}. Merci de confirmer la réception.`

  await notify({
    type: 'info',
    title: '💸 Paiement décaissé : confirmation requise',
    body: corps,
    module: 'depense',
    forUsers: [d.beneficiaireUid],
    link: '/'
  })
}
