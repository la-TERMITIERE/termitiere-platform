// Vœux de bonne année : une mini enveloppe d'invitation pend à la barre du haut pendant la
// période du nouvel an (du 1er janvier 2027 à 00h00 ; elle disparaît le 7 janvier). Au clic,
// une animation d'enveloppe qui s'ouvre révèle une carte en verre qui souhaite la bonne année
// à la personne connectée, par son nom. Aperçu hors période : « #voeux » dans l'URL (et en dev).
import { useEffect, useRef, useState } from 'react'
import './voeux.css'

const CLE_MASQUE = 'vx_voeux_2027_masque'
// Clé du jour courant (AAAA-MM-JJ, heure locale) : fermer l'enveloppe la masque seulement pour
// aujourd'hui ; le lendemain elle revient toute seule, et ainsi chaque jour jusqu'au 7 janvier.
const jourCle = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
const COULEURS = ['#E8C879', '#E4151E', '#F6DFA0', '#2EAA3F', '#ffffff', '#BC3C31']
const DUREE_OUVERTURE = 1250 // ms d'animation de l'enveloppe avant la carte

// Fenêtre d'affichage : du 1er janvier 2027 00h00 au 7 janvier 2027 00h00 (disparaît le 7).
const DEBUT = new Date(2027, 0, 1, 0, 0, 0)
const FIN = new Date(2027, 0, 7, 0, 0, 0)
export const estPeriodeVoeux = (d = new Date()) => d >= DEBUT && d < FIN

const apercuForce = () => {
  try {
    // En développement (serveur local) : visible partout pour l'aperçu. En production : seulement la période.
    if (import.meta.env && import.meta.env.DEV) return true
    return /voeux/i.test(window.location.hash) || /voeux/i.test(window.location.search)
  } catch { return false }
}
const animationsCoupees = () => {
  try {
    return document.documentElement.classList.contains('sans-animations')
      || window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch { return false }
}

// Civilité : « M. » pour un homme, « Mme » pour une femme (selon le sexe de la fiche).
// On retire un éventuel titre déjà présent dans le nom pour ne pas le doubler (ex. « M. M. Sam »).
const sansTitre = (n) => String(n || '').replace(/^\s*(mme\.?|mlle\.?|m\.?|mr\.?|monsieur|madame|mademoiselle)\s+/i, '').trim()
export const salutationNom = (nom, sexe) => {
  const base = sansTitre(nom)
  const civ = sexe === 'F' ? 'Mme' : sexe === 'M' ? 'M.' : ''
  if (civ && base) return `${civ} ${base}`
  return (nom && String(nom).trim()) || 'Cher membre'
}

export default function VoeuxNouvelAn({ nom, sexe }) {
  const apercu = apercuForce()
  const [tic, setTic] = useState(0) // force un re-rendu pile aux bornes de la fenêtre (minuit)
  const actif = estPeriodeVoeux() || apercu
  const [visible, setVisible] = useState(() => {
    if (apercu) return true
    try { return localStorage.getItem(CLE_MASQUE) !== jourCle() } catch { return true }
  })
  const [ouvert, setOuvert] = useState(false)
  const [phase, setPhase] = useState('enveloppe') // 'enveloppe' (animation) puis 'carte'
  const feuxRef = useRef(null)
  const confettiRef = useRef(null)
  const minuterie = useRef(0)

  const ouvrir = () => {
    setOuvert(true)
    if (animationsCoupees()) { setPhase('carte'); return }
    setPhase('enveloppe')
    clearTimeout(minuterie.current)
    minuterie.current = setTimeout(() => setPhase('carte'), DUREE_OUVERTURE)
  }
  const fermer = () => { clearTimeout(minuterie.current); setOuvert(false); setPhase('enveloppe') }

  // Feux d'artifice + confettis : seulement quand la carte est affichée.
  useEffect(() => {
    if (!ouvert || phase !== 'carte' || animationsCoupees()) return
    let raf1 = 0, raf2 = 0, timer = 0
    const feux = feuxRef.current, conf = confettiRef.current
    if (!feux || !conf) return
    const cxF = feux.getContext('2d'), cxC = conf.getContext('2d')
    let partsF = [], partsC = []

    const dim = () => {
      feux.width = feux.offsetWidth; feux.height = feux.offsetHeight
      const r = conf.parentElement.getBoundingClientRect(); conf.width = r.width; conf.height = r.height
    }
    dim(); window.addEventListener('resize', dim)

    const tir = (x, y, c) => {
      const m = 40 + (Math.random() * 20 | 0)
      for (let i = 0; i < m; i++) {
        const a = (Math.PI * 2 * i) / m, v = 2 + Math.random() * 3.4
        partsF.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vie: 1, c })
      }
    }
    const boucleF = () => {
      cxF.clearRect(0, 0, feux.width, feux.height)
      for (let i = partsF.length - 1; i >= 0; i--) {
        const p = partsF[i]
        p.x += p.vx; p.y += p.vy; p.vy += 0.028; p.vx *= 0.99; p.vie -= 0.012
        if (p.vie <= 0) { partsF.splice(i, 1); continue }
        cxF.globalAlpha = Math.max(p.vie, 0); cxF.fillStyle = p.c
        cxF.beginPath(); cxF.arc(p.x, p.y, 2.3, 0, 7); cxF.fill()
      }
      cxF.globalAlpha = 1; raf1 = requestAnimationFrame(boucleF)
    }
    const lancerConfetti = () => {
      partsC = []
      for (let i = 0; i < 150; i++) {
        partsC.push({
          x: Math.random() * conf.width, y: -10 - Math.random() * conf.height * 0.5,
          vx: (Math.random() - 0.5) * 2, vy: 1.6 + Math.random() * 2.8, r: 3 + Math.random() * 4.5,
          c: COULEURS[Math.random() * COULEURS.length | 0], rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3
        })
      }
    }
    const boucleC = () => {
      cxC.clearRect(0, 0, conf.width, conf.height)
      for (let i = 0; i < partsC.length; i++) {
        const p = partsC[i]; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.vy += 0.03
        cxC.save(); cxC.translate(p.x, p.y); cxC.rotate(p.rot)
        cxC.fillStyle = p.c; cxC.fillRect(-p.r / 2, -p.r / 2, p.r, p.r * 0.6); cxC.restore()
      }
      raf2 = requestAnimationFrame(boucleC)
    }

    lancerConfetti(); boucleF(); boucleC()
    timer = setInterval(() => {
      tir(feux.width * (0.12 + Math.random() * 0.76), feux.height * (0.12 + Math.random() * 0.42),
        COULEURS[Math.random() * COULEURS.length | 0])
    }, 1200)

    return () => {
      cancelAnimationFrame(raf1); cancelAnimationFrame(raf2); clearInterval(timer)
      window.removeEventListener('resize', dim)
    }
  }, [ouvert, phase])

  useEffect(() => {
    if (!ouvert) return
    const onKey = (e) => { if (e.key === 'Escape') fermer() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ouvert])

  useEffect(() => () => clearTimeout(minuterie.current), [])

  // Apparition PILE à 00h00 le 1er janvier (et disparition pile le 7), sans recharger la page :
  // on planifie un re-rendu exactement à la prochaine borne de la fenêtre. Hors aperçu uniquement.
  useEffect(() => {
    if (apercu) return
    const maintenant = Date.now()
    const borne = [DEBUT.getTime(), FIN.getTime()].find((t) => t > maintenant)
    if (!borne) return
    // setTimeout plafonne à ~24,8 jours : au-delà on réveille plus tôt et on re-planifie (via `tic`).
    const delai = Math.min(borne - maintenant, 2_000_000_000)
    const id = setTimeout(() => setTic((n) => n + 1), delai)
    return () => clearTimeout(id)
  }, [apercu, tic])

  if (!actif || !visible) return null

  const masquer = (e) => {
    e.stopPropagation()
    setVisible(false)
    if (!apercu) { try { localStorage.setItem(CLE_MASQUE, jourCle()) } catch { /* stockage indisponible */ } }
  }
  const prenom = salutationNom(nom, sexe)
  const logoSecours = (e) => { e.target.src = '/termitiere-logo.png' }

  return (
    <>
      {/* Mini enveloppe d'invitation suspendue à la barre du haut */}
      <div className="vx-wrap">
        <span className="vx-pin" aria-hidden="true" />
        <span className="vx-ficelle" aria-hidden="true" />
        <button className="vx-env" onClick={ouvrir} aria-label="Ouvrir les vœux de bonne année 2027">
          <span className="vx-env-flap" aria-hidden="true" />
          <img className="vx-env-fili" src="/logo-mark.png" alt="" aria-hidden="true" onError={logoSecours} />
          <span className="vx-sceau" aria-hidden="true">★</span>
          <span className="vx-env-titre">Bonne année</span>
          <span className="vx-env-an">2027</span>
          <span className="vx-env-sous">Cliquez pour voir les vœux</span>
        </button>
        <button className="vx-fermeuse" onClick={masquer} aria-label="Masquer l'enveloppe" title="Masquer">✕</button>
      </div>

      {ouvert && (
        <div className="vx-voile" role="dialog" aria-modal="true" aria-label="Vœux de bonne année 2027"
          onClick={(e) => { if (e.target === e.currentTarget) fermer() }}>

          {phase === 'enveloppe' ? (
            <div className="vx-ouv" aria-hidden="true">
              <div className="vx-ouv-dos" />
              <div className="vx-ouv-lettre"><span>LA TERMITIÈRE</span><b>Bonne année 2027 !</b></div>
              <div className="vx-ouv-cotes" />
              <div className="vx-ouv-poche" />
              <div className="vx-ouv-flap" />
              <div className="vx-ouv-sceau" />
            </div>
          ) : (
            <>
              <canvas className="vx-feux" ref={feuxRef} aria-hidden="true" />
              <div className="vx-carte">
                <img className="vx-filigrane" src="/termitiere-logo.png" alt="" aria-hidden="true" onError={logoSecours} />
                <canvas className="vx-confetti" ref={confettiRef} aria-hidden="true" />
                <button className="vx-fermer" onClick={fermer} aria-label="Fermer">✕</button>

                <div className="vx-bandeau">
                  <span className="vx-lueur" /><span className="vx-filet" />
                  <img className="vx-logo" src="/logo-mark.png" alt="LA TERMITIÈRE" onError={logoSecours} />
                  <p className="vx-salut">{prenom},</p>
                  <p className="vx-surtitre">LA TERMITIÈRE vous souhaite</p>
                  <p className="vx-voeux">une très belle et heureuse année</p>
                  <p className="vx-annee">2027</p>
                </div>

                {/* Personnage qui lève son verre pour souhaiter la bonne année */}
                <img className="vx-perso" src="/voeux-personnage.png" alt="Une personne qui lève son verre pour la nouvelle année" />

                <div className="vx-corps">
                  <p className="vx-intro">Bonne et heureuse année 2027 !</p>
                  <p>Merci d'avoir avancé à nos côtés cette année. Que celle qui s'ouvre vous apporte santé, réussite et de beaux projets.</p>
                  <p>Qu'elle nous garde audacieux, unis et déterminés.</p>
                  <div className="vx-sep" aria-hidden="true">•</div>
                  <p className="vx-slogan">Toujours dans l'action<span className="vx-pts">...</span> !</p>
                  <p className="vx-proverbe">Et surtout, n'oubliez pas : seul on va vite, mais ensemble on va plus loin.</p>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </>
  )
}
