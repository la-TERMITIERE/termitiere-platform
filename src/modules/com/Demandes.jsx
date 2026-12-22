// Boîte de demandes MAXI COM (Phase 2) : réception centralisée des demandes clients.
// Appelé par index.jsx. Lit/écrit com_demandes ; lit com_clients pour relier une demande à un client.
import { useMemo, useState } from 'react'
import { Inbox, Plus, Pencil, Trash2, User, Phone, Mail } from 'lucide-react'
import Card from '../../shared/ui/Card'
import Button from '../../shared/ui/Button'
import Modal from '../../shared/ui/Modal'
import Table from '../../shared/ui/Table'
import ActionIcone from '../../shared/ui/ActionIcone'
import ChampRecherche from '../../shared/ui/ChampRecherche'
import FormGroup from '../../shared/forms/FormGroup'
import Input from '../../shared/forms/Input'
import Select from '../../shared/forms/Select'
import { useCollection } from '../../hooks/useFirestore'
import { useAuth } from '../../hooks/useAuth'
import { isReadOnlyRole, isFullAccessRole } from '../../core/roles'
import { addItem, updateItem, removeItem } from '../../core/db'
import { toast } from '../../core/notifications'
import { glassModalProps, icone3D } from '../../utils/color'
import { formatDateShort } from '../../utils/formatters'
import {
  COLLECTION_DEMANDES, COLLECTION_CLIENTS, COULEUR_COM, SECTEURS_COM, SOURCES,
  TYPES_DEMANDE, STATUTS_DEMANDE, demandeVide, statutDemande, labelTypeDemande, labelSecteur, couleurSecteur
} from './data'

const dateMs = (d) => (d.dateReception ? formatDateShort(new Date(d.dateReception).toISOString().slice(0, 10)) : ':')

export default function Demandes() {
  const { data: demandes } = useCollection(COLLECTION_DEMANDES)
  const { data: clients } = useCollection(COLLECTION_CLIENTS)
  const role = useAuth((s) => s.role)
  const peutEcrire = !isReadOnlyRole(role)

  const [recherche, setRecherche] = useState('')
  const [filtreStatut, setFiltreStatut] = useState('')
  const [modal, setModal] = useState(null)
  const [saving, setSaving] = useState(false)

  const liste = useMemo(
    () => (demandes || [])
      .filter((d) => (filtreStatut ? d.statut === filtreStatut : true))
      .sort((a, b) => (b.dateReception || 0) - (a.dateReception || 0)),
    [demandes, filtreStatut]
  )

  const champ = (k, v) => setModal((m) => ({ ...m, data: { ...m.data, [k]: v } }))

  async function save() {
    if (saving) return
    const d = modal.data
    if (!d.nom.trim() && !d.message.trim()) return toast.error('Indiquez au moins un nom ou un message')
    setSaving(true)
    try {
      if (modal.id) await updateItem(COLLECTION_DEMANDES, modal.id, d)
      else await addItem(COLLECTION_DEMANDES, d)
      toast.success('Demande enregistrée ✓')
      setModal(null)
    } catch (e) { toast.error(e.message) } finally { setSaving(false) }
  }

  async function changerStatut(d, statut) {
    try { await updateItem(COLLECTION_DEMANDES, d.id, { statut }) } catch (e) { toast.error(e.message) }
  }

  const nomClient = (id) => (clients || []).find((c) => c.id === id)?.nom || ''

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-[2rem] p-4 text-white shadow-[0_16px_32px_-16px_rgba(0,0,0,0.5)]"
        style={{ background: `linear-gradient(135deg, ${COULEUR_COM}e6 0%, #1A1A1Ad9 100%)` }}>
        <div className="pointer-events-none absolute -right-12 -top-16 h-40 w-40 rounded-full opacity-25" style={{ background: 'radial-gradient(circle, #ffffff 0%, transparent 70%)' }} />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/15 to-transparent" />

        <div className="relative flex flex-wrap items-center gap-3">
          <div style={{ width: 48, height: 48, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, ...icone3D(COULEUR_COM) }}>
            <Inbox size={22} color="white" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-extrabold">Demandes</h2>
            <p className="text-sm text-white/80">{(demandes || []).length} demande(s)</p>
          </div>
          <ChampRecherche variant="glass" value={recherche} onChange={setRecherche} placeholder="Rechercher une demande…" />
        </div>

        <div className="relative mt-3 flex flex-wrap items-end gap-2">
          <select value={filtreStatut} onChange={(e) => setFiltreStatut(e.target.value)}
            className="w-full rounded-xl border border-white/25 bg-white/15 px-3 py-1.5 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-white/25 focus:outline-none focus:ring-2 focus:ring-white/40 sm:w-48 [&>option]:text-gray-800">
            <option value="">Tous les statuts</option>
            {STATUTS_DEMANDE.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          {peutEcrire && (
            <button type="button" onClick={() => setModal({ data: demandeVide(), id: null })}
              className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-white/90 px-3.5 py-1.5 text-sm font-bold shadow-sm backdrop-blur-md transition hover:-translate-y-0.5 hover:bg-white"
              style={{ color: COULEUR_COM }}>
              <Plus size={15} />Nouvelle demande
            </button>
          )}
        </div>
      </div>

      <Card className="p-0">
        <Table searchBy={['nom', 'telephone', 'email', 'message']} searchQuery={recherche} onRowClick={(r) => setModal({ data: { ...demandeVide(), ...r }, id: r.id })}
          columns={[
            { key: 'nom', label: 'Demandeur', render: (r) => (
              <span>
                <span className="block font-semibold">{r.nom || 'Anonyme'}</span>
                <span className="block text-xs text-gray-400">{labelTypeDemande(r.type)}</span>
              </span>
            ) },
            { key: 'secteur', label: 'Secteur', render: (r) => r.secteur
              ? <span className="rounded-full px-2 py-0.5 text-xs font-bold text-white" style={{ background: couleurSecteur(r.secteur) }}>{labelSecteur(r.secteur)}</span>
              : <span className="text-gray-300">:</span> },
            { key: 'date', label: 'Reçue le', render: (r) => <span className="text-xs text-gray-600">{dateMs(r)}</span> },
            { key: 'responsable', label: 'Responsable', render: (r) => r.responsable || <span className="text-gray-300">:</span> },
            { key: 'statut', label: 'Statut', render: (r) => peutEcrire ? (
              <Select value={r.statut} onClick={(e) => e.stopPropagation()} onChange={(e) => { e.stopPropagation(); changerStatut(r, e.target.value) }}
                options={STATUTS_DEMANDE.map((s) => ({ value: s.id, label: s.label }))} className="!py-1 !text-xs" />
            ) : (
              <span className="rounded-full px-2 py-0.5 text-xs font-bold text-white" style={{ background: statutDemande(r.statut).color }}>{statutDemande(r.statut).label}</span>
            ) },
            { key: 'actions', label: '', align: 'right', render: (r) => (
              <div className="flex justify-end gap-1">
                {peutEcrire && <ActionIcone icone={Pencil} tone="modifier" title="Ouvrir" onClick={(e) => { e.stopPropagation(); setModal({ data: { ...demandeVide(), ...r }, id: r.id }) }} />}
                {isFullAccessRole(role) && <ActionIcone icone={Trash2} tone="supprimer" title="Supprimer" onClick={(e) => { e.stopPropagation(); if (confirm('Supprimer cette demande ?')) removeItem(COLLECTION_DEMANDES, r.id) }} />}
              </div>
            ) }
          ]}
          rows={liste}
          empty="Aucune demande pour le moment." emptyIcon={Inbox}
        />
      </Card>

      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.id ? 'Demande' : 'Nouvelle demande'} size="lg"
        {...glassModalProps(COULEUR_COM)}
        footer={<><Button variant="ghost" onClick={() => setModal(null)}>Fermer</Button>{peutEcrire && <Button onClick={save} loading={saving}>Enregistrer</Button>}</>}>
        {modal && (
          <div className="grid gap-x-4 sm:grid-cols-2">
            <FormGroup label="Nom du demandeur"><Input value={modal.data.nom} onChange={(e) => champ('nom', e.target.value)} /></FormGroup>
            <FormGroup label="Type">
              <Select value={modal.data.type} onChange={(e) => champ('type', e.target.value)}
                options={TYPES_DEMANDE.map((t) => ({ value: t.id, label: t.label }))} />
            </FormGroup>
            <FormGroup label="Téléphone"><Input value={modal.data.telephone} onChange={(e) => champ('telephone', e.target.value)} /></FormGroup>
            <FormGroup label="E-mail"><Input type="email" value={modal.data.email} onChange={(e) => champ('email', e.target.value)} /></FormGroup>
            <FormGroup label="Secteur">
              <Select value={modal.data.secteur} onChange={(e) => champ('secteur', e.target.value)}>
                <option value="">À préciser</option>
                {SECTEURS_COM.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </Select>
            </FormGroup>
            <FormGroup label="Provenance">
              <Select value={modal.data.source} onChange={(e) => champ('source', e.target.value)}>
                <option value="">À préciser</option>
                {SOURCES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </Select>
            </FormGroup>
            <FormGroup label="Message" className="sm:col-span-2">
              <textarea className="input-base min-h-[80px]" value={modal.data.message} onChange={(e) => champ('message', e.target.value)} placeholder="Demande du client…" />
            </FormGroup>
            <FormGroup label="Statut">
              <Select value={modal.data.statut} onChange={(e) => champ('statut', e.target.value)}
                options={STATUTS_DEMANDE.map((s) => ({ value: s.id, label: s.label }))} />
            </FormGroup>
            <FormGroup label="Responsable"><Input value={modal.data.responsable} onChange={(e) => champ('responsable', e.target.value)} placeholder="Qui s'en occupe" /></FormGroup>
            <FormGroup label="Relier à un client" className="sm:col-span-2">
              <Select value={modal.data.clientId} onChange={(e) => champ('clientId', e.target.value)}>
                <option value="">Aucun</option>
                {(clients || []).map((c) => <option key={c.id} value={c.id}>{c.nom}{c.prenom ? ' ' + c.prenom : ''}{c.telephone ? ' : ' + c.telephone : ''}</option>)}
              </Select>
              {modal.data.clientId && <p className="mt-1 text-xs text-gray-500">Relié à {nomClient(modal.data.clientId)}</p>}
            </FormGroup>
            <FormGroup label="Note interne" className="sm:col-span-2">
              <Input value={modal.data.notesInternes} onChange={(e) => champ('notesInternes', e.target.value)} placeholder="Visible par l'équipe seulement" />
            </FormGroup>
            <FormGroup label="Réponse apportée" className="sm:col-span-2">
              <textarea className="input-base min-h-[64px]" value={modal.data.reponse} onChange={(e) => champ('reponse', e.target.value)} placeholder="Ce qui a été répondu au client…" />
            </FormGroup>
          </div>
        )}
      </Modal>
    </div>
  )
}
