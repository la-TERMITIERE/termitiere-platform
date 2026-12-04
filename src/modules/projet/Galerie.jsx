// Galerie photos : avancement des projets (envoi de fichiers et prise de photo directe).
// On choisit d'abord un secteur (cartes), puis un album par projet ; un clic sur une vignette l'agrandit.
// Les images jointes aux tâches et aux projets (volet Documents) s'y montrent aussi ; on les supprime là-bas.
import { useState, useMemo, useRef, useEffect, useCallback } from 'react'
import { Camera, Upload, Trash2, X, ChevronLeft, ChevronRight, ImageIcon, SwitchCamera, Plus, Loader2 } from 'lucide-react'
import Card from '../../shared/ui/Card'
import Button from '../../shared/ui/Button'
import Modal from '../../shared/ui/Modal'
import BandeauVolet, { BoutonBande } from '../../shared/ui/BandeauVolet'
import ChampRecherche, { correspond } from '../../shared/ui/ChampRecherche'
import { useCollection } from '../../hooks/useFirestore'
import { updateItem } from '../../core/db'
import { compresserImageFichier } from '../../utils/fichiers'
import { formatDateShort } from '../../utils/formatters'
import { audit } from '../../core/audit'
import { toast } from '../../core/notifications'
import { useAuthStore } from '../../core/auth'
import { isReadOnlyRole } from '../../core/roles'
import { marquerVoletVu } from './vues'
import { projetsVisibles, scopeParProjets, parCreationDesc, peutSupprimerEgpro } from './logic'
import DossierProjet from './DossierProjet'
import CartesSecteur, { EnTeteChoix, grouperParSecteur, idSecteur, carteTous, TOUS } from './CartesSecteur'

const TEAL = '#0d9488'
const STYLE_CHAMP = 'w-full min-w-0 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400'

function genId() { return `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` }

// La plus récente d'abord : l'ordre des vignettes est aussi celui de l'agrandissement.
const recentes = (images) => [...(images || [])].sort((a, b) => (b.date || 0) - (a.date || 0))

// Une pièce jointe qui est une image devient une photo de l'album, avec sa provenance.
const photosJointes = (pieces, origine) => (pieces || [])
  .filter((x) => String(x.type || '').startsWith('image/') && x.dataURL)
  .map((x) => ({ id: x.id, nom: x.nom, dataURL: x.dataURL, legende: x.legende || '', date: x.createdAt || 0, origine }))

export default function Galerie() {
  const { data: projetsTous } = useCollection('projets')
  const { data: tachesTous } = useCollection('projet_taches')
  const { user, role } = useAuthStore()
  // Le superviseur consulte, mais ne supprime pas.
  // Accès complet pour la secrétaire/l'agent, sauf la suppression (réservée).
  const peutSupprimer = peutSupprimerEgpro(role)
  const peutAjouter = !isReadOnlyRole(role)
  useEffect(() => { marquerVoletVu(user?.uid, 'projetGalerie') }, [user?.uid])
  // Cloisonnement : un chef de projet ne voit que la galerie de ses projets.
  const projets = useMemo(() => [...projetsVisibles(projetsTous, user, role)].sort(parCreationDesc), [projetsTous, user, role])

  const [recherche, setRecherche] = useState('')
  const [ouverts, setOuverts]     = useState({})
  const [secteur, setSecteur]     = useState('') // '' : les cartes
  const [ajout, setAjout]         = useState(false)
  const [ajoutProjetId, setAjoutProjetId] = useState('')
  const [legende, setLegende]     = useState('')
  const [uploading, setUploading] = useState(false)
  const [lightbox, setLightbox]   = useState(null) // { images, index }

  // Caméra
  const [cameraOpen, setCameraOpen] = useState(false)
  const [cameraFace, setCameraFace] = useState('environment') // 'environment' | 'user'
  const [cameraErr, setCameraErr]   = useState('')
  const videoRef  = useRef(null)
  const streamRef = useRef(null)
  const canvasRef = useRef(null)
  const inputUpload = useRef(null)

  const projetActif = projets.find((p) => p.id === ajoutProjetId) || null
  // Toutes les photos de chaque projet : celles de la galerie, puis celles jointes au projet ou à ses tâches.
  const photos = useMemo(() => {
    const taches = scopeParProjets(tachesTous, projets)
    return new Map(projets.map((p) => [p.id, recentes([
      ...(p.galerie || []),
      ...photosJointes(p.pieces, 'Document du projet'),
      ...taches.filter((t) => t.projetId === p.id).flatMap((t) => photosJointes(t.pieces, `Tâche : ${t.titre}`))
    ])]))
  }, [projets, tachesTous])
  const nbDe = (liste) => liste.reduce((n, p) => n + (photos.get(p.id)?.length || 0), 0)
  const total = nbDe(projets)

  const surLesCartes = !secteur && !recherche.trim()
  const cartes = grouperParSecteur(projets)
    .map((s) => {
      const nb = nbDe(s.projets)
      return { ...s, nb, sous: nb > 1 ? 'photos' : 'photo' }
    })
    .filter((c) => c.nb > 0)
  if (cartes.length > 1 || cartes.reduce((n, c) => n + c.nb, 0) < total) {
    cartes.push({ ...carteTous, nb: total, sous: total > 1 ? 'photos' : 'photo' })
  }
  const carteChoisie = cartes.find((c) => c.id === secteur)

  const albums = projets
    .filter((p) => !secteur || secteur === TOUS || idSecteur(p) === secteur)
    .map((p) => {
      const toutes = photos.get(p.id) || []
      const nomTrouve = correspond(recherche, p.nom)
      return { projet: p, images: nomTrouve ? toutes : toutes.filter((i) => correspond(recherche, i.legende, i.nom, i.origine)) }
    })
    .filter((a) => a.images.length > 0)

  // Le secteur est déjà choisi : ses albums sont montrés d'emblée.
  const deplie = (id) => ouverts[id] ?? true

  const ouvrirAjout = (id = '') => { setAjoutProjetId(id); setLegende(''); setAjout(true) }

  const terminerAjout = (id) => {
    setLegende('')
    setAjout(false)
    setOuverts((o) => ({ ...o, [id]: true }))
  }

  // ── Ajout d'images ─────────────────────────────────────────────────────
  const ajouterImages = async (files) => {
    if (!projetActif) { toast.error('Sélectionnez un projet avant d\'ajouter des photos.'); return }
    if (!files?.length) return
    setUploading(true)
    try {
      const nouvelles = []
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/')) { toast.error(`${file.name} : ce n'est pas une image.`); continue }
        try {
          const dataURL = await compresserImageFichier(file)
          nouvelles.push({
            id: genId(),
            nom: file.name,
            dataURL,
            legende: legende.trim() || '',
            date: Date.now(),
            taille: Math.floor(dataURL.length * 3 / 4),
            ajouteParUid: user?.uid || null
          })
        } catch (e) { toast.error(`${file.name} : ${e.message}`) }
      }
      if (!nouvelles.length) return
      const galerie = [...(projetActif.galerie || []), ...nouvelles]
      await updateItem('projets', projetActif.id, { galerie, updatedAt: Date.now() })
      await audit('projet', 'photos_ajoutees', `${nouvelles.length} photo(s) → ${projetActif.nom}`)
      toast.success(`${nouvelles.length} photo${nouvelles.length > 1 ? 's' : ''} ajoutée${nouvelles.length > 1 ? 's' : ''}`)
      terminerAjout(projetActif.id)
    } finally {
      setUploading(false)
      if (inputUpload.current) inputUpload.current.value = ''
    }
  }

  // ── Caméra getUserMedia ────────────────────────────────────────────────
  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
  }, [])

  const startCamera = useCallback(async (facing) => {
    stopStream()
    setCameraErr('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        videoRef.current.play()
      }
    } catch (e) {
      setCameraErr('Impossible d\'accéder à la caméra. Vérifiez les permissions du navigateur.')
    }
  }, [stopStream])

  const ouvrirCamera = () => {
    if (!projetActif) { toast.error('Sélectionnez un projet avant de prendre une photo.'); return }
    setAjout(false)
    setCameraErr('')
    setCameraOpen(true)
  }

  const fermerCamera = () => {
    stopStream()
    setCameraOpen(false)
  }

  // Démarrer le flux quand la caméra s'ouvre, le couper quand elle se ferme ou quand on quitte la page.
  useEffect(() => {
    if (cameraOpen) startCamera(cameraFace)
    else stopStream()
    return stopStream
  }, [cameraOpen, cameraFace, startCamera, stopStream])

  const prendrePhoto = async () => {
    if (!videoRef.current || !canvasRef.current || !projetActif) return
    const video  = videoRef.current
    const canvas = canvasRef.current
    canvas.width  = video.videoWidth  || 1280
    canvas.height = video.videoHeight || 720
    canvas.getContext('2d').drawImage(video, 0, 0)
    const dataURL = canvas.toDataURL('image/jpeg', 0.85)
    const img = {
      id:      genId(),
      nom:     `photo_${new Date().toISOString().slice(0,19).replace(/[:T]/g,'-')}.jpg`,
      dataURL,
      legende: legende.trim() || '',
      date:    Date.now(),
      taille:  Math.floor(dataURL.length * 3 / 4),
      ajouteParUid: user?.uid || null
    }
    const galerie = [...(projetActif.galerie || []), img]
    await updateItem('projets', projetActif.id, { galerie, updatedAt: Date.now() })
    await audit('projet', 'photos_ajoutees', `1 photo → ${projetActif.nom}`)
    toast.success('Photo enregistrée')
    fermerCamera()
    terminerAjout(projetActif.id)
  }

  // ── Suppression ────────────────────────────────────────────────────────
  const supprimerImage = async (projetId, imgId) => {
    if (!peutSupprimer) return
    if (!window.confirm('Supprimer cette photo ?')) return
    const projet = projets.find((p) => p.id === projetId)
    if (!projet) return
    const galerie = (projet.galerie || []).filter((i) => i.id !== imgId)
    await updateItem('projets', projetId, { galerie, updatedAt: Date.now() })
  }

  // ── Agrandissement ─────────────────────────────────────────────────────
  const prevImg = useCallback(() => setLightbox((l) => l && ({ ...l, index: (l.index - 1 + l.images.length) % l.images.length })), [])
  const nextImg = useCallback(() => setLightbox((l) => l && ({ ...l, index: (l.index + 1) % l.images.length })), [])

  const agrandi = !!lightbox
  useEffect(() => {
    if (!agrandi) return
    const onKey = (e) => {
      if (e.key === 'ArrowLeft')  prevImg()
      if (e.key === 'ArrowRight') nextImg()
      if (e.key === 'Escape')     setLightbox(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [agrandi, prevImg, nextImg])

  const image = lightbox?.images[lightbox.index]

  return (
    <div className="space-y-4">
      <BandeauVolet couleur={TEAL} icone={ImageIcon} titre="Galerie photos"
        sous={`${total} photo${total > 1 ? 's' : ''} : avancement de chantier`}
        pied={<>
          <ChampRecherche variant="glass" value={recherche} onChange={setRecherche} placeholder="Projet, légende…" className="!w-auto min-w-[12rem] flex-1 sm:max-w-sm" />
          {peutAjouter && projets.length > 0 && (
            <BoutonBande icone={Plus} onClick={() => ouvrirAjout()}>Ajouter des photos</BoutonBande>
          )}
        </>} />

      {!surLesCartes && carteChoisie && <EnTeteChoix carte={carteChoisie} onRetour={() => { setSecteur(''); setRecherche('') }} />}

      {surLesCartes && cartes.length > 0 ? (
        <CartesSecteur cartes={cartes} onChoisir={setSecteur} />
      ) : !albums.length ? (
        total ? (
          <Card><p className="py-10 text-center text-sm text-gray-400">Aucune photo ne correspond.</p></Card>
        ) : (
          <section className="rounded-3xl border border-teal-100 bg-gradient-to-b from-teal-50 to-white p-6 text-center shadow-sm dark:border-white/10 dark:from-teal-500/10 dark:to-transparent">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-teal-600 text-white shadow-[0_10px_20px_-8px_#0d9488]">
              <Camera size={26} aria-hidden="true" />
            </span>
            <h3 className="mt-3 text-base font-extrabold text-gray-900 dark:text-gray-100">Aucune photo pour le moment</h3>
            <p className="mx-auto mt-1 max-w-sm text-xs text-gray-600 dark:text-gray-300">Photographiez le chantier ou le champ pour suivre l’avancement, projet par projet.</p>
            {peutAjouter && projets.length > 0 && (
              <button type="button" onClick={() => ouvrirAjout()} className="pj-pilule pj-teal pj-pilule--grande mt-3 inline-flex">
                <Plus size={14} aria-hidden="true" /> Ajouter des photos
              </button>
            )}
          </section>
        )
      ) : (
        <div className="space-y-2.5">
          {albums.map(({ projet, images }) => (
            <DossierProjet key={projet.id} projet={projet} ouvert={deplie(projet.id)}
              onBasculer={() => setOuverts((o) => ({ ...o, [projet.id]: !deplie(projet.id) }))}
              sous={`${images.length} photo${images.length > 1 ? 's' : ''}${images[0].date ? ` · ${formatDateShort(images[0].date)}` : ''}`}
              apercu={
                <span aria-hidden="true" className="flex shrink-0 -space-x-3">
                  {images.slice(0, 3).map((i) => (
                    <img key={i.id} src={i.dataURL} alt="" className="h-9 w-9 rounded-lg border-2 border-white object-cover shadow-sm dark:border-[#1d2226]" />
                  ))}
                </span>
              }
              action={peutAjouter && (
                <button type="button" onClick={() => ouvrirAjout(projet.id)} className="pj-ico pj-teal shrink-0"
                  title="Ajouter des photos" aria-label={`Ajouter des photos à ${projet.nom}`}>
                  <Plus size={15} />
                </button>
              )}>
              <div className="grid grid-cols-3 gap-1.5 p-2 sm:grid-cols-4 lg:grid-cols-6">
                {images.map((img, idx) => (
                  <div key={img.id} className="relative aspect-square overflow-hidden rounded-xl bg-gray-100">
                    <button type="button" onClick={() => setLightbox({ images, index: idx })}
                      aria-label={`Agrandir ${img.legende || img.nom || 'la photo'}`}
                      className="block h-full w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-500">
                      <img src={img.dataURL} alt={img.legende || img.nom || ''} loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-200 hover:scale-105" />
                    </button>
                    {img.date && (
                      <span className="pointer-events-none absolute bottom-1 left-1 rounded bg-black/55 px-1 py-0.5 text-[9px] text-white">{formatDateShort(img.date)}</span>
                    )}
                    {/* Toujours visible : au doigt, il n'y a pas de survol. */}
                    {img.origine && (
                      <span className="pointer-events-none absolute left-1 top-1 rounded bg-teal-700/85 px-1 py-0.5 text-[9px] font-bold text-white">
                        {img.origine.startsWith('Tâche') ? 'Tâche' : 'Document'}
                      </span>
                    )}
                    {peutSupprimer && !img.origine && (
                      <button type="button" onClick={() => supprimerImage(projet.id, img.id)} title="Supprimer" aria-label="Supprimer la photo"
                        className="absolute right-1 top-1 rounded-full bg-red-500/90 p-1 text-white shadow-sm hover:bg-red-600">
                        <Trash2 size={11} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </DossierProjet>
          ))}
        </div>
      )}

      {ajout && (
        <Modal open onClose={() => setAjout(false)} title="Ajouter des photos">
          <div className="space-y-3">
            <label className="block text-xs font-bold text-gray-600">Projet
              <select className={`${STYLE_CHAMP} mt-1 font-normal`} value={ajoutProjetId} onChange={(e) => setAjoutProjetId(e.target.value)}>
                <option value="">Choisir un projet</option>
                {projets.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
              </select>
            </label>
            <label className="block text-xs font-bold text-gray-600">Légende (optionnel)
              <input className={`${STYLE_CHAMP} mt-1 font-normal`} placeholder="Ex : coulage de la dalle" value={legende} onChange={(e) => setLegende(e.target.value)} />
            </label>
            <input ref={inputUpload} type="file" accept="image/*" multiple className="hidden"
              onChange={(e) => ajouterImages(e.target.files)} />
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => inputUpload.current?.click()} disabled={!projetActif || uploading}
                className="pj-pilule pj-teal pj-pilule--grande justify-center">
                {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                {uploading ? 'Ajout…' : 'Choisir'}
              </button>
              <button type="button" onClick={ouvrirCamera} disabled={!projetActif || uploading}
                className="pj-pilule pj-pilule--contour pj-teal pj-pilule--grande justify-center">
                <Camera size={14} /> Photographier
              </button>
            </div>
            {!projetActif && <p className="text-center text-xs text-gray-400">Choisissez d’abord un projet.</p>}
          </div>
        </Modal>
      )}

      {/* Canvas caché pour la capture */}
      <canvas ref={canvasRef} className="hidden" />

      {cameraOpen && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black">
          <div className="flex items-center justify-between px-4 py-3">
            <button type="button" onClick={fermerCamera} aria-label="Fermer la caméra" className="rounded-full bg-white/10 p-2 text-white hover:bg-white/20">
              <X size={20} />
            </button>
            <p className="text-sm font-semibold text-white">{projetActif?.nom}</p>
            <button type="button" onClick={() => setCameraFace((f) => (f === 'environment' ? 'user' : 'environment'))}
              className="rounded-full bg-white/10 p-2 text-white hover:bg-white/20" title="Retourner la caméra">
              <SwitchCamera size={20} />
            </button>
          </div>

          <div className="relative flex flex-1 items-center justify-center overflow-hidden">
            {cameraErr ? (
              <div className="flex flex-col items-center gap-3 px-8 text-center">
                <Camera size={40} className="text-white/40" />
                <p className="text-sm text-white/70">{cameraErr}</p>
                <Button onClick={() => startCamera(cameraFace)} size="sm">Réessayer</Button>
              </div>
            ) : (
              <video ref={videoRef} autoPlay playsInline muted className="max-h-full max-w-full object-contain" />
            )}
          </div>

          <div className="flex flex-col items-center gap-3 px-4 pb-8 pt-4">
            <input
              className="w-full max-w-sm rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-sm text-white placeholder-white/40 focus:outline-none focus:ring-2 focus:ring-teal-400"
              placeholder="Légende (optionnel)" value={legende} onChange={(e) => setLegende(e.target.value)} />
            <button type="button" onClick={prendrePhoto} disabled={!!cameraErr} title="Prendre la photo"
              className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-white/20 text-white shadow-lg transition-transform hover:bg-white/30 active:scale-95 disabled:opacity-40">
              <Camera size={28} />
            </button>
          </div>
        </div>
      )}

      {image && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90" onClick={() => setLightbox(null)} role="dialog" aria-modal="true">
          <button type="button" aria-label="Fermer" className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20" onClick={() => setLightbox(null)}>
            <X size={20} />
          </button>
          {lightbox.images.length > 1 && (
            <button type="button" aria-label="Photo précédente" className="absolute left-2 z-10 rounded-full bg-black/50 p-2 text-white hover:bg-white/20"
              onClick={(e) => { e.stopPropagation(); prevImg() }}>
              <ChevronLeft size={22} />
            </button>
          )}
          <div className="flex max-h-screen max-w-4xl flex-col items-center gap-3 p-4" onClick={(e) => e.stopPropagation()}>
            <img src={image.dataURL} alt={image.legende || ''} className="max-h-[80vh] max-w-full rounded-lg object-contain shadow-2xl" />
            {image.legende && <p className="text-center text-sm text-white/80">{image.legende}</p>}
            {image.origine && <p className="text-center text-xs text-white/70">{image.origine}</p>}
            <p className="text-xs text-white/50">
              {lightbox.index + 1} / {lightbox.images.length}
              {image.date ? ` · ${formatDateShort(image.date)}` : ''}
            </p>
          </div>
          {lightbox.images.length > 1 && (
            <button type="button" aria-label="Photo suivante" className="absolute right-2 z-10 rounded-full bg-black/50 p-2 text-white hover:bg-white/20"
              onClick={(e) => { e.stopPropagation(); nextImg() }}>
              <ChevronRight size={22} />
            </button>
          )}
        </div>
      )}
    </div>
  )
}
