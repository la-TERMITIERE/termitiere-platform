// Vente depuis le tableau de bord d'un projet d'élevage relié à MAXI-AGRO : crée une facture BROUILLON
// dans MAXI-AGRO (même fonction que la Facturation). Le stock ne bouge qu'au circuit habituel
// (sortie demandée, approuvée, certifiée) ; la vente compte dans le projet une fois la facture certifiée.
import { useState } from 'react'
import Modal from '../../shared/ui/Modal'
import Button from '../../shared/ui/Button'
import { toast } from '../../core/notifications'
import { formatMoney, todayStr } from '../../utils/formatters'
import { calcTotaux, creerFactureBrouillon } from '../agro/factureWorkflow'

const champ = 'w-full rounded-xl border border-white/70 bg-white/60 px-3 py-2 text-sm backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-emerald-400'

export default function FormVenteAgro({ projet, especes, restants, nbFactures, user, onFermer }) {
  const [form, setForm] = useState({
    especeId: especes[0]?.id || '', nombre: '', prix: projet.prixVentePrevu ? String(projet.prixVentePrevu) : '',
    client: '', tel: '', date: todayStr()
  })
  const [envoi, setEnvoi] = useState(false)
  const maj = (cle) => (e) => setForm((f) => ({ ...f, [cle]: e.target.value }))
  const espece = especes.find((e) => e.id === form.especeId)
  const nombre = Math.round(Number(form.nombre))
  const prix = Math.round(Number(form.prix))
  const total = nombre > 0 && prix > 0 ? nombre * prix : 0
  const erreur = !espece ? "Choisissez l'espèce vendue."
    : !(nombre > 0) ? 'Indiquez un nombre supérieur à 0.'
    : nombre > restants ? `Il ne reste que ${restants} sujet${restants > 1 ? 's' : ''} vivant${restants > 1 ? 's' : ''} d'après MAXI-AGRO.`
    : !(prix > 0) ? 'Indiquez le prix par sujet.'
    : !form.client.trim() ? 'Indiquez le nom du client.'
    : !form.date ? 'Indiquez la date.' : null

  const valider = async () => {
    if (erreur || envoi) return
    setEnvoi(true)
    try {
      const lignes = [{ articleId: espece.id, article: espece.nom, articleType: 'animal', articleCat: espece.cat || '', qte: nombre, prixUnit: prix, total }]
      const { totalHT, totalTTC } = calcTotaux(lignes, 0, 0)
      const numero = await creerFactureBrouillon({
        date: form.date,
        client: { nom: form.client.trim(), tel: form.tel.trim(), adresse: '', email: '' },
        apporteur: '', lieuVente: 'ferme', localite: '', lignes, remise: 0, tva: 0, totalHT, totalTTC,
        // Lien vers le projet : le tableau de bord montre ses factures encore en attente.
        projetId: projet.id, projetNom: projet.nom || ''
      }, user, nbFactures)
      toast.success(`Facture ${numero} créée dans MAXI-AGRO : à faire valider dans Facturation`)
      onFermer()
    } catch (e) {
      toast.error(e?.message || "La facture n'a pas pu être créée.")
    } finally { setEnvoi(false) }
  }

  return (
    <Modal open onClose={onFermer} title="Vendre : facture MAXI-AGRO" size="sm"
      footer={<><Button variant="ghost" onClick={onFermer}>Annuler</Button><Button onClick={valider} disabled={!!erreur || envoi}>{envoi ? 'Création…' : 'Créer la facture'}</Button></>}>
      <div className="space-y-3">
        <p className="rounded-xl bg-emerald-50 px-3 py-2 text-[11px] text-emerald-800">
          La facture part en brouillon dans MAXI-AGRO. Elle suit ensuite le circuit habituel : sortie demandée, approuvée, puis certifiée. La vente compte ici une fois certifiée.
        </p>
        <label className="block text-xs font-medium text-gray-600">Espèce vendue
          <select className={`${champ} mt-1`} value={form.especeId} onChange={maj('especeId')}>
            {especes.map((e) => <option key={e.id} value={e.id}>{e.nom}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-gray-600">Nombre de sujets
            <input type="number" inputMode="numeric" min="1" step="1" className={`${champ} mt-1`} value={form.nombre} onChange={maj('nombre')} autoFocus />
          </label>
          <label className="block text-xs font-medium text-gray-600">Prix par sujet (FCFA)
            <input type="number" inputMode="numeric" min="0" className={`${champ} mt-1`} value={form.prix} onChange={maj('prix')} />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-gray-600">Client
            <input type="text" maxLength={80} className={`${champ} mt-1`} value={form.client} onChange={maj('client')} />
          </label>
          <label className="block text-xs font-medium text-gray-600">Téléphone (facultatif)
            <input type="tel" maxLength={30} className={`${champ} mt-1`} value={form.tel} onChange={maj('tel')} />
          </label>
        </div>
        <label className="block text-xs font-medium text-gray-600">Date
          <input type="date" className={`${champ} mt-1`} value={form.date} onChange={maj('date')} />
        </label>
        {total > 0 && <p className="text-right text-sm font-extrabold text-gray-900">Total : {formatMoney(total)}</p>}
        {(form.nombre !== '' || form.client !== '') && erreur && <p className="text-xs font-semibold text-red-600">{erreur}</p>}
      </div>
    </Modal>
  )
}
