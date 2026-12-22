// Réseaux sociaux MAXI COM (Phase 4) : abonnés et engagement réels via l'API Meta Graph.
// Appelé par index.jsx. Aucune donnée inventée : tout vient de la fonction social-report.
import { useEffect, useMemo, useState } from 'react'
import { Share2, Users, Heart, MessageCircle, Share, Info, RefreshCw, ExternalLink } from 'lucide-react'
import { Link } from 'react-router-dom'
import Card from '../../shared/ui/Card'
import Button from '../../shared/ui/Button'
import FormGroup from '../../shared/forms/FormGroup'
import Select from '../../shared/forms/Select'
import { useCollection } from '../../hooks/useFirestore'
import { useAuth } from '../../hooks/useAuth'
import { peutVoirVoletsAdmin } from '../../core/roles'
import { icone3D } from '../../utils/color'
import { formatDateShort } from '../../utils/formatters'
import { socialCompte, messageErreurSocial } from './socialClient'
import { TuileKPI } from './Tuiles'
import { COULEUR_COM, labelSecteur, labelPlateforme, couleurPlateforme } from './data'

export default function Reseaux() {
  const { data: config } = useCollection('com_config')
  const role = useAuth((s) => s.role)
  const comptes = useMemo(() => {
    const s = (config || []).find((x) => x.id === 'social')
    return (s?.comptes || []).filter((c) => c.compteId)
  }, [config])

  const [compteId, setCompteId] = useState('')
  const [etat, setEtat] = useState({ chargement: false, data: null, erreur: '' })

  const compte = comptes.find((c) => c.id === compteId) || comptes[0] || null
  useEffect(() => { if (!compteId && comptes[0]) setCompteId(comptes[0].id) }, [comptes, compteId])

  async function charger() {
    if (!compte) return
    setEtat({ chargement: true, data: null, erreur: '' })
    const r = await socialCompte(compte.plateforme, compte.compteId)
    if (r.ok) setEtat({ chargement: false, data: r, erreur: '' })
    else setEtat({ chargement: false, data: null, erreur: messageErreurSocial(r.error) })
  }
  useEffect(() => { if (compte) charger() }, [compte?.compteId, compte?.plateforme]) // eslint-disable-line react-hooks/exhaustive-deps

  const d = etat.data
  const couleur = compte ? couleurPlateforme(compte.plateforme) : COULEUR_COM

  return (
    <div className="space-y-5">
      <div className="relative overflow-hidden rounded-[2rem] p-4 text-white shadow-[0_16px_32px_-16px_rgba(0,0,0,0.5)]"
        style={{ background: `linear-gradient(135deg, ${COULEUR_COM}e6 0%, #1A1A1Ad9 100%)` }}>
        <div className="pointer-events-none absolute -right-12 -top-16 h-40 w-40 rounded-full opacity-25" style={{ background: 'radial-gradient(circle, #ffffff 0%, transparent 70%)' }} />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/15 to-transparent" />
        <div className="relative flex flex-wrap items-center gap-3">
          <div style={{ width: 48, height: 48, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, ...icone3D(COULEUR_COM) }}>
            <Share2 size={22} color="white" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-extrabold">Réseaux sociaux</h2>
            <p className="text-sm text-white/80">Abonnés et engagement réels (Facebook, Instagram)</p>
          </div>
        </div>
      </div>

      {comptes.length === 0 ? (
        <Card className="p-6 text-center">
          <Info className="mx-auto mb-3" size={28} style={{ color: COULEUR_COM }} />
          <p className="font-bold text-gray-800">Aucun compte relié pour le moment</p>
          <p className="mt-1 text-sm text-gray-500">Reliez une Page Facebook ou un compte Instagram professionnel pour voir ses statistiques réelles.</p>
          {peutVoirVoletsAdmin(role) && <Link to="/com/parametres" className="mt-3 inline-block"><Button>Aller aux paramètres</Button></Link>}
        </Card>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <FormGroup label="Compte" className="mb-0 w-64">
              <Select value={compte?.id || ''} onChange={(e) => setCompteId(e.target.value)}
                options={comptes.map((c) => ({ value: c.id, label: `${labelPlateforme(c.plateforme)} : ${c.nom || labelSecteur(c.secteur)}` }))} />
            </FormGroup>
            <Button variant="ghost" className="ml-auto" onClick={charger} loading={etat.chargement}><RefreshCw size={16} />Actualiser</Button>
          </div>

          {etat.erreur && (
            <Card className="p-5 text-center">
              <Info className="mx-auto mb-2" size={24} style={{ color: COULEUR_COM }} />
              <p className="text-sm text-gray-600">{etat.erreur}</p>
            </Card>
          )}

          {d && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <TuileKPI className="sm:col-span-2" titre="Abonnés" valeur={d.abonnes} sousTitre={d.nom} icon={Users} accent={couleur} />
                <TuileKPI titre="Publications" valeur={d.publications} icon={Share2} accent="#0284c7" />
                <TuileKPI titre="Engagement" valeur={d.engagementTotal} sousTitre="10 derniers posts" icon={Heart} accent="#C8114E" />
              </div>

              <Card title="Dernières publications" className="p-0">
                {d.posts.length === 0 ? <p className="p-5 text-center text-sm text-gray-400">Aucune publication récente.</p> : (
                  <ul className="divide-y divide-gray-100">
                    {d.posts.map((p, i) => (
                      <li key={i} className="flex items-start gap-3 p-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm text-gray-700">{p.texte || '(sans texte)'}</p>
                          <p className="mt-0.5 text-xs text-gray-400">{p.date ? formatDateShort(new Date(p.date).toISOString().slice(0, 10)) : ''}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-3 text-xs text-gray-600">
                          <span className="inline-flex items-center gap-1"><Heart size={12} />{p.likes}</span>
                          <span className="inline-flex items-center gap-1"><MessageCircle size={12} />{p.commentaires}</span>
                          {p.partages > 0 && <span className="inline-flex items-center gap-1"><Share size={12} />{p.partages}</span>}
                          {p.lien && <a href={p.lien} target="_blank" rel="noreferrer" className="text-gray-400 hover:text-gray-700" title="Voir la publication"><ExternalLink size={13} /></a>}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </>
          )}
        </>
      )}
    </div>
  )
}
