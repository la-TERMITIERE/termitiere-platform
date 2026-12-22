// Paramètres MAXI COM (Phases 3 & 4) : relier les sites web à Google Analytics 4
// et les comptes réseaux sociaux à l'API Meta.
// Appelé par index.jsx (réservé à l'administration). Lit/écrit com_config (docs « ga » et « social »).
import { useEffect, useMemo, useState } from 'react'
import { Settings, Plus, Trash2, Copy, Check, Globe, Share2 } from 'lucide-react'
import Card from '../../shared/ui/Card'
import Button from '../../shared/ui/Button'
import FormGroup from '../../shared/forms/FormGroup'
import Input from '../../shared/forms/Input'
import Select from '../../shared/forms/Select'
import { useCollection } from '../../hooks/useFirestore'
import { setItem } from '../../core/db'
import { toast } from '../../core/notifications'
import { icone3D } from '../../utils/color'
import { gaWhoami } from './gaClient'
import { socialStatus } from './socialClient'
import { COULEUR_COM, SECTEURS_COM, PLATEFORMES, compteSocialVide, plateforme } from './data'

const siteVide = () => ({ id: Math.random().toString(36).slice(2, 10), nom: '', secteur: '', propertyId: '', measurementId: '' })

export default function Parametres() {
  const { data: config } = useCollection('com_config')
  const cfg = useMemo(() => (config || []).find((x) => x.id === 'ga'), [config])
  const cfgSocial = useMemo(() => (config || []).find((x) => x.id === 'social'), [config])
  const [sites, setSites] = useState([])
  const [comptes, setComptes] = useState([])
  const [emailService, setEmailService] = useState('')
  const [metaConfigure, setMetaConfigure] = useState(null)
  const [copie, setCopie] = useState(false)
  const [saving, setSaving] = useState(false)
  const [savingSocial, setSavingSocial] = useState(false)
  const [charge, setCharge] = useState(false)
  const [chargeSocial, setChargeSocial] = useState(false)

  useEffect(() => { if (cfg && !charge) { setSites(Array.isArray(cfg.sites) ? cfg.sites : []); setCharge(true) } }, [cfg, charge])
  useEffect(() => { if (cfgSocial && !chargeSocial) { setComptes(Array.isArray(cfgSocial.comptes) ? cfgSocial.comptes : []); setChargeSocial(true) } }, [cfgSocial, chargeSocial])
  useEffect(() => { gaWhoami().then((r) => { if (r.ok) setEmailService(r.email || '') }) }, [])
  useEffect(() => { socialStatus().then((r) => { if (r.ok) setMetaConfigure(!!r.configure) }) }, [])

  const majSite = (id, k, v) => setSites((l) => l.map((s) => (s.id === id ? { ...s, [k]: v } : s)))
  const majCompte = (id, k, v) => setComptes((l) => l.map((c) => (c.id === id ? { ...c, [k]: v } : c)))

  async function enregistrer() {
    if (saving) return
    setSaving(true)
    try {
      const propres = sites.map((s) => ({ ...s, propertyId: String(s.propertyId || '').replace(/[^0-9]/g, '') }))
      await setItem('com_config', 'ga', { sites: propres })
      setSites(propres)
      toast.success('Paramètres enregistrés ✓')
    } catch (e) { toast.error(e.message) } finally { setSaving(false) }
  }

  async function enregistrerSocial() {
    if (savingSocial) return
    setSavingSocial(true)
    try {
      const propres = comptes.map((c) => ({ ...c, compteId: String(c.compteId || '').replace(/[^A-Za-z0-9_.-]/g, '') }))
      await setItem('com_config', 'social', { comptes: propres })
      setComptes(propres)
      toast.success('Comptes réseaux enregistrés ✓')
    } catch (e) { toast.error(e.message) } finally { setSavingSocial(false) }
  }

  function copierEmail() {
    if (!emailService) return
    navigator.clipboard?.writeText(emailService).then(() => { setCopie(true); setTimeout(() => setCopie(false), 2000) })
  }

  return (
    <div className="space-y-5">
      <div className="relative overflow-hidden rounded-[2rem] p-4 text-white shadow-[0_16px_32px_-16px_rgba(0,0,0,0.5)]"
        style={{ background: `linear-gradient(135deg, ${COULEUR_COM}e6 0%, #1A1A1Ad9 100%)` }}>
        <div className="pointer-events-none absolute -right-12 -top-16 h-40 w-40 rounded-full opacity-25" style={{ background: 'radial-gradient(circle, #ffffff 0%, transparent 70%)' }} />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/15 to-transparent" />
        <div className="relative flex flex-wrap items-center gap-3">
          <div style={{ width: 48, height: 48, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, ...icone3D(COULEUR_COM) }}>
            <Settings size={22} color="white" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-extrabold">Paramètres : sites et analytics</h2>
            <p className="text-sm text-white/80">Reliez chaque site web à sa propriété Google Analytics 4</p>
          </div>
        </div>
      </div>

      <Card title="Comment brancher un site" className="p-4">
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-gray-700">
          <li>Créez une propriété Google Analytics 4 pour le site (analytics.google.com).</li>
          <li>Posez la balise GA4 sur le site vitrine (balise « Google tag », identifiant commençant par <code>G-</code>).</li>
          <li>Dans GA4 : Administration → Gestion des accès à la propriété → ajoutez l'adresse ci-dessous en rôle <b>Lecteur</b>.</li>
          <li>Copiez l'identifiant de propriété (un nombre, Administration → Détails de la propriété) et saisissez-le ci-dessous.</li>
        </ol>
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-white/70 bg-white/60 p-3">
          <Globe size={16} style={{ color: COULEUR_COM }} />
          <span className="text-sm font-medium text-gray-700">Compte de service à autoriser :</span>
          {emailService
            ? <><code className="rounded bg-gray-100 px-2 py-0.5 text-xs">{emailService}</code>
                <button type="button" onClick={copierEmail} className="inline-flex items-center gap-1 text-xs font-bold" style={{ color: COULEUR_COM }}>{copie ? <Check size={13} /> : <Copy size={13} />}{copie ? 'Copié' : 'Copier'}</button></>
            : <span className="text-sm text-gray-400">(disponible une fois la connexion serveur configurée)</span>}
        </div>
      </Card>

      <Card title="Sites reliés" className="p-4">
        <div className="space-y-3">
          {sites.length === 0 && <p className="text-sm text-gray-400">Aucun site relié pour le moment.</p>}
          {sites.map((s) => (
            <div key={s.id} className="grid items-end gap-3 rounded-2xl border border-white/70 bg-white/50 p-3 sm:grid-cols-[1.4fr_1fr_1fr_auto]">
              <FormGroup label="Nom du site" className="mb-0"><Input value={s.nom} onChange={(e) => majSite(s.id, 'nom', e.target.value)} placeholder="Site MAXI AGRO" /></FormGroup>
              <FormGroup label="Secteur" className="mb-0">
                <Select value={s.secteur} onChange={(e) => majSite(s.id, 'secteur', e.target.value)}>
                  <option value="">À préciser</option>
                  {SECTEURS_COM.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                </Select>
              </FormGroup>
              <FormGroup label="ID propriété GA4" className="mb-0"><Input value={s.propertyId} onChange={(e) => majSite(s.id, 'propertyId', e.target.value)} placeholder="123456789" /></FormGroup>
              <button type="button" onClick={() => setSites((l) => l.filter((x) => x.id !== s.id))} className="mb-0.5 inline-flex h-10 w-10 items-center justify-center rounded-xl text-red-500 transition-colors hover:bg-red-50" title="Retirer"><Trash2 size={16} /></button>
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between">
          <Button variant="ghost" onClick={() => setSites((l) => [...l, siteVide()])}><Plus size={16} />Ajouter un site</Button>
          <Button onClick={enregistrer} loading={saving}>Enregistrer</Button>
        </div>
      </Card>

      <Card title="Réseaux sociaux (Facebook & Instagram)" className="p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-white/70 bg-white/60 p-3">
          <Share2 size={16} style={{ color: COULEUR_COM }} />
          <span className="text-sm text-gray-700">Jeton Meta sur le serveur :</span>
          {metaConfigure === null
            ? <span className="text-sm text-gray-400">(vérification…)</span>
            : metaConfigure
              ? <span className="inline-flex items-center gap-1 text-sm font-bold text-green-600"><Check size={14} />configuré</span>
              : <span className="text-sm font-bold text-amber-600">à configurer (variable META_ACCESS_TOKEN sur Netlify)</span>}
        </div>
        <p className="mb-3 text-xs text-gray-500">Saisissez l'identifiant de la Page Facebook ou du compte Instagram professionnel. Les chiffres (abonnés, engagement) viennent de l'API officielle Meta.</p>
        <div className="space-y-3">
          {comptes.length === 0 && <p className="text-sm text-gray-400">Aucun compte relié pour le moment.</p>}
          {comptes.map((c) => (
            <div key={c.id} className="grid items-end gap-3 rounded-2xl border border-white/70 bg-white/50 p-3 sm:grid-cols-[1fr_1fr_1fr_1.2fr_auto]">
              <FormGroup label="Plateforme" className="mb-0">
                <Select value={c.plateforme} onChange={(e) => majCompte(c.id, 'plateforme', e.target.value)}
                  options={PLATEFORMES.map((p) => ({ value: p.id, label: p.label }))} />
              </FormGroup>
              <FormGroup label="Nom" className="mb-0"><Input value={c.nom} onChange={(e) => majCompte(c.id, 'nom', e.target.value)} placeholder="Page MAXI AGRO" /></FormGroup>
              <FormGroup label="Secteur" className="mb-0">
                <Select value={c.secteur} onChange={(e) => majCompte(c.id, 'secteur', e.target.value)}>
                  <option value="">À préciser</option>
                  {SECTEURS_COM.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                </Select>
              </FormGroup>
              <FormGroup label={plateforme(c.plateforme)?.aide || 'Identifiant du compte'} className="mb-0"><Input value={c.compteId} onChange={(e) => majCompte(c.id, 'compteId', e.target.value)} placeholder="1234567890" /></FormGroup>
              <button type="button" onClick={() => setComptes((l) => l.filter((x) => x.id !== c.id))} className="mb-0.5 inline-flex h-10 w-10 items-center justify-center rounded-xl text-red-500 transition-colors hover:bg-red-50" title="Retirer"><Trash2 size={16} /></button>
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between">
          <Button variant="ghost" onClick={() => setComptes((l) => [...l, compteSocialVide()])}><Plus size={16} />Ajouter un compte</Button>
          <Button onClick={enregistrerSocial} loading={savingSocial}>Enregistrer</Button>
        </div>
      </Card>
    </div>
  )
}
