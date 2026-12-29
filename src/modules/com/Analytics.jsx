// Analytics MAXI COM (Phase 3) : statistiques web réelles, lues depuis Google Analytics 4.
// Appelé par index.jsx. Aucune donnée inventée : tout vient de la fonction ga-report (API GA4).
import { useEffect, useMemo, useState } from 'react'
import { Globe, Users, Eye, MousePointerClick, Activity, MapPin, Compass, Info, RefreshCw } from 'lucide-react'
import { Link } from 'react-router-dom'
import Card from '../../shared/ui/Card'
import Button from '../../shared/ui/Button'
import FormGroup from '../../shared/forms/FormGroup'
import Select from '../../shared/forms/Select'
import { useCollection } from '../../hooks/useFirestore'
import { useAuth } from '../../hooks/useAuth'
import { peutVoirVoletsAdmin } from '../../core/roles'
import { icone3D } from '../../utils/color'
import { gaOverview, gaRealtime, messageErreurGa } from './gaClient'
import VisiteursEnDirect from './VisiteursEnDirect'
import { TuileKPI } from './Tuiles'
import { COULEUR_COM, labelSecteur } from './data'

const RANGES = [
  { id: '7j', label: '7 derniers jours' },
  { id: '28j', label: '28 derniers jours' },
  { id: '90j', label: '90 derniers jours' },
  { id: '365j', label: '12 derniers mois' }
]

function Classement({ titre, icone: Icone, lignes, cleLabel, cleVal }) {
  const max = Math.max(1, ...(lignes || []).map((l) => l[cleVal] || 0))
  return (
    <Card title={titre} className="p-4">
      {(!lignes || lignes.length === 0) ? <p className="py-3 text-center text-sm text-gray-400">Aucune donnée.</p> : (
        <ul className="space-y-2">
          {lignes.map((l, i) => (
            <li key={i}>
              <div className="mb-0.5 flex items-center justify-between gap-2 text-sm">
                <span className="flex min-w-0 items-center gap-1.5 text-gray-700"><Icone size={13} style={{ color: COULEUR_COM }} /><span className="truncate">{l[cleLabel] || '(inconnu)'}</span></span>
                <span className="font-bold text-gray-800">{l[cleVal]}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full" style={{ width: `${Math.round((l[cleVal] / max) * 100)}%`, background: COULEUR_COM }} /></div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export default function Analytics() {
  const { data: config } = useCollection('com_config')
  const role = useAuth((s) => s.role)
  const sites = useMemo(() => {
    const ga = (config || []).find((x) => x.id === 'ga')
    return (ga?.sites || []).filter((s) => s.propertyId)
  }, [config])

  const [siteId, setSiteId] = useState('')
  const [range, setRange] = useState('28j')
  const [etat, setEtat] = useState({ chargement: false, data: null, erreur: '' })
  const [tempsReel, setTempsReel] = useState(null)

  const site = sites.find((s) => s.id === siteId) || sites[0] || null
  useEffect(() => { if (!siteId && sites[0]) setSiteId(sites[0].id) }, [sites, siteId])

  async function charger() {
    if (!site) return
    setEtat({ chargement: true, data: null, erreur: '' })
    const ov = await gaOverview(site.propertyId, range)
    if (ov.ok) setEtat({ chargement: false, data: ov, erreur: '' })
    else setEtat({ chargement: false, data: null, erreur: messageErreurGa(ov.error) })
  }
  useEffect(() => { if (site) charger() }, [site?.propertyId, range]) // eslint-disable-line react-hooks/exhaustive-deps

  // Temps réel : rafraîchi tout seul toutes les 20 s (le globe et le compteur en direct restent vivants).
  useEffect(() => {
    if (!site) { setTempsReel(null); return }
    let actif = true
    const tic = async () => { const rt = await gaRealtime(site.propertyId); if (actif) setTempsReel(rt.ok ? rt : null) }
    tic()
    const id = setInterval(tic, 20000)
    return () => { actif = false; clearInterval(id) }
  }, [site?.propertyId])

  const d = etat.data

  return (
    <div className="space-y-5">
      <div className="relative overflow-hidden rounded-[2rem] p-4 text-white shadow-[0_16px_32px_-16px_rgba(0,0,0,0.5)]"
        style={{ background: `linear-gradient(135deg, ${COULEUR_COM}e6 0%, #1A1A1Ad9 100%)` }}>
        <div className="pointer-events-none absolute -right-12 -top-16 h-40 w-40 rounded-full opacity-25" style={{ background: 'radial-gradient(circle, #ffffff 0%, transparent 70%)' }} />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/15 to-transparent" />
        <div className="relative flex flex-wrap items-center gap-3">
          <div style={{ width: 48, height: 48, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, ...icone3D(COULEUR_COM) }}>
            <Globe size={22} color="white" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-extrabold">Statistiques des sites web</h2>
            <p className="text-sm text-white/80">Données réelles Google Analytics 4</p>
          </div>
          {tempsReel && (
            <div className="rounded-2xl bg-white/15 px-4 py-2 text-center backdrop-blur-md">
              <p className="flex items-center gap-1.5 text-xs text-white/80"><Activity size={13} /> En direct</p>
              <p className="text-2xl font-extrabold">{tempsReel.actifs}</p>
              <p className="text-[11px] text-white/70">visiteur(s) actif(s)</p>
            </div>
          )}
        </div>
      </div>

      {sites.length === 0 ? (
        <Card className="p-6 text-center">
          <Info className="mx-auto mb-3" size={28} style={{ color: COULEUR_COM }} />
          <p className="font-bold text-gray-800">Aucun site relié pour le moment</p>
          <p className="mt-1 text-sm text-gray-500">Reliez un site web à sa propriété Google Analytics 4 pour voir ses statistiques réelles.</p>
          {peutVoirVoletsAdmin(role) && <Link to="/com/parametres" className="mt-3 inline-block"><Button>Aller aux paramètres</Button></Link>}
        </Card>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <FormGroup label="Site" className="mb-0 w-56">
              <Select value={site?.id || ''} onChange={(e) => setSiteId(e.target.value)}
                options={sites.map((s) => ({ value: s.id, label: s.nom || labelSecteur(s.secteur) || 'Site' }))} />
            </FormGroup>
            <FormGroup label="Période" className="mb-0 w-48">
              <Select value={range} onChange={(e) => setRange(e.target.value)} options={RANGES.map((r) => ({ value: r.id, label: r.label }))} />
            </FormGroup>
            <Button variant="ghost" className="ml-auto" onClick={charger} loading={etat.chargement}><RefreshCw size={16} />Actualiser</Button>
          </div>

          {tempsReel && (
            <Card title="Visiteurs en direct" className="p-4">
              <VisiteursEnDirect pays={tempsReel.pays || []} actifs={tempsReel.actifs || 0} />
            </Card>
          )}

          {etat.erreur && (
            <Card className="p-5 text-center">
              <Info className="mx-auto mb-2" size={24} style={{ color: COULEUR_COM }} />
              <p className="text-sm text-gray-600">{etat.erreur}</p>
            </Card>
          )}

          {d && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <TuileKPI className="sm:col-span-2 lg:col-span-2" titre="Visiteurs" valeur={d.totaux.visiteurs} sousTitre={`${d.totaux.nouveaux} nouveau(x)`} icon={Users} accent={COULEUR_COM} />
                <TuileKPI titre="Sessions" valeur={d.totaux.sessions} icon={MousePointerClick} accent="#0284c7" />
                <TuileKPI titre="Pages vues" valeur={d.totaux.pagesVues} icon={Eye} accent="#2EAA3F" />
                <TuileKPI titre="Durée moyenne" valeur={`${d.totaux.dureeMoyenne}s`} sousTitre={`taux de rebond ${d.totaux.tauxRebond}%`} icon={Activity} accent="#d97706" className="sm:col-span-2 lg:col-span-2" />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Classement titre="Pages les plus consultées" icone={Eye} lignes={d.pages} cleLabel="page" cleVal="vues" />
                <Classement titre="Sources de trafic" icone={Compass} lignes={d.sources} cleLabel="source" cleVal="sessions" />
                <Classement titre="Pays des visiteurs" icone={Globe} lignes={d.pays} cleLabel="pays" cleVal="visiteurs" />
                <Classement titre="Villes des visiteurs" icone={MapPin} lignes={d.villes} cleLabel="ville" cleVal="visiteurs" />
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}
