// Fiche détaillée d'un client MAXI COM : coordonnées, rattachement et historique des échanges.
// Appelé par Clients.jsx. Écrit l'historique via updateItem('com_clients', id, { echanges }).
import { useState } from 'react'
import { Phone, Mail, MapPin, Building2, Tag, Compass, Plus, MessageSquare, MessageCircle } from 'lucide-react'
import Modal from '../../shared/ui/Modal'
import Button from '../../shared/ui/Button'
import FormGroup from '../../shared/forms/FormGroup'
import Input from '../../shared/forms/Input'
import Select from '../../shared/forms/Select'
import { updateItem } from '../../core/db'
import { toast } from '../../core/notifications'
import { glassModalProps } from '../../utils/color'
import {
  COLLECTION_CLIENTS, COULEUR_COM, TYPES_ECHANGE,
  labelSecteur, couleurSecteur, labelSource, labelCategorie, couleurCategorie, labelTypeEchange
} from './data'

const dateCourte = (ms) => (ms ? new Date(ms).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : ':')

// Numéro au format international pour WhatsApp (indicatif Bénin 229 par défaut).
const numeroWhatsApp = (tel) => {
  let d = String(tel || '').replace(/\D/g, '')
  if (!d) return ''
  if (d.startsWith('00')) d = d.slice(2)
  if (d.startsWith('229')) return d
  if (d.startsWith('0')) d = d.slice(1)
  return '229' + d
}

function Ligne({ icone: Icone, children }) {
  if (!children) return null
  return (
    <div className="flex items-center gap-2 text-sm text-gray-700">
      <Icone size={15} style={{ color: COULEUR_COM }} />
      <span>{children}</span>
    </div>
  )
}

export default function ClientDetailModal({ client, onClose, peutEcrire = false }) {
  const [typeEchange, setTypeEchange] = useState('appel')
  const [texteEchange, setTexteEchange] = useState('')
  const [enregistre, setEnregistre] = useState(false)

  if (!client) return null
  const echanges = Array.isArray(client.echanges) ? [...client.echanges].sort((a, b) => (b.date || 0) - (a.date || 0)) : []
  const nomComplet = `${client.nom || ''}${client.prenom ? ' ' + client.prenom : ''}`.trim()

  async function ajouterEchange() {
    if (enregistre) return
    if (!texteEchange.trim()) return toast.error('Décrivez l\'échange')
    setEnregistre(true)
    try {
      const liste = [...(client.echanges || []), { date: Date.now(), type: typeEchange, texte: texteEchange.trim() }]
      await updateItem(COLLECTION_CLIENTS, client.id, { echanges: liste })
      toast.success('Échange enregistré ✓')
      setTexteEchange('')
    } catch (e) { toast.error(e.message) } finally { setEnregistre(false) }
  }

  return (
    <Modal open={!!client} onClose={onClose} title={nomComplet || 'Client'} size="lg" {...glassModalProps(COULEUR_COM)}>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <span className="rounded-full px-2.5 py-0.5 text-xs font-bold text-white" style={{ background: couleurSecteur(client.secteur) }}>
            {labelSecteur(client.secteur)}
          </span>
          <span className="rounded-full px-2.5 py-0.5 text-xs font-bold text-white" style={{ background: couleurCategorie(client.categorie) }}>
            {labelCategorie(client.categorie)}
          </span>
        </div>

        {/* Carnet : contact rapide */}
        {(client.telephone || client.email) && (
          <div className="flex flex-wrap gap-2">
            {client.telephone && (
              <a href={`tel:${client.telephone}`}
                className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-bold text-white shadow-sm transition hover:-translate-y-0.5"
                style={{ background: COULEUR_COM }}>
                <Phone size={15} />Appeler
              </a>
            )}
            {client.telephone && (
              <a href={`https://wa.me/${numeroWhatsApp(client.telephone)}`} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-bold text-white shadow-sm transition hover:-translate-y-0.5"
                style={{ background: '#25D366' }}>
                <MessageCircle size={15} />WhatsApp
              </a>
            )}
            {client.email && (
              <a href={`mailto:${client.email}`}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm font-bold transition hover:-translate-y-0.5"
                style={{ borderColor: COULEUR_COM, color: COULEUR_COM }}>
                <Mail size={15} />E-mail
              </a>
            )}
          </div>
        )}

        <div className="grid gap-2 rounded-2xl border border-white/70 bg-white/60 p-4 backdrop-blur-md sm:grid-cols-2">
          <Ligne icone={Phone}>{client.telephone}</Ligne>
          <Ligne icone={Mail}>{client.email}</Ligne>
          <Ligne icone={MapPin}>{client.adresse}</Ligne>
          <Ligne icone={Building2}>{client.entreprise}</Ligne>
          <Ligne icone={Compass}>Provenance : {labelSource(client.source)}</Ligne>
          <Ligne icone={Tag}>Enregistré le {dateCourte(client.dateEnregistrement)}</Ligne>
        </div>

        {client.observations && (
          <div className="rounded-2xl border border-white/70 bg-white/60 p-4 text-sm text-gray-700 backdrop-blur-md">
            <p className="mb-1 font-semibold text-gray-800">Observations</p>
            {client.observations}
          </div>
        )}

        <div>
          <p className="mb-2 flex items-center gap-2 font-semibold text-gray-800">
            <MessageSquare size={16} style={{ color: COULEUR_COM }} /> Historique des échanges
          </p>
          {peutEcrire && (
            <div className="mb-3 flex flex-wrap items-end gap-2 rounded-2xl border border-white/70 bg-white/50 p-3 backdrop-blur-md">
              <FormGroup label="Type" className="mb-0 w-32">
                <Select value={typeEchange} onChange={(e) => setTypeEchange(e.target.value)}
                  options={TYPES_ECHANGE.map((t) => ({ value: t.id, label: t.label }))} />
              </FormGroup>
              <FormGroup label="Note" className="mb-0 min-w-[12rem] flex-1">
                <Input value={texteEchange} onChange={(e) => setTexteEchange(e.target.value)} placeholder="Ce qui a été dit ou fait…" />
              </FormGroup>
              <Button onClick={ajouterEchange} loading={enregistre}><Plus size={16} />Ajouter</Button>
            </div>
          )}
          {echanges.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-gray-200 p-4 text-center text-sm text-gray-400">Aucun échange consigné pour le moment.</p>
          ) : (
            <ul className="space-y-2">
              {echanges.map((e, i) => (
                <li key={i} className="rounded-xl border border-white/70 bg-white/60 px-3 py-2 text-sm backdrop-blur-md">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold" style={{ color: COULEUR_COM }}>{labelTypeEchange(e.type)}</span>
                    <span className="text-xs text-gray-400">{dateCourte(e.date)}</span>
                  </div>
                  <p className="mt-0.5 text-gray-700">{e.texte}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  )
}
