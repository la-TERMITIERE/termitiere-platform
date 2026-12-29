// Globe 3D des visiteurs en direct (MAXI COM). Librairie « cobe » (WebGL, légère).
// Un point lumineux par pays où se trouvent des visiteurs ACTIFS maintenant (données GA4
// temps réel : aucune invention). On peut le faire tourner au doigt ou à la souris.
// Prop : pays = [{ code (ISO2), pays, actifs }].
import { useEffect, useRef, useState } from 'react'
import createGlobe from 'cobe'
import { CENTROIDES } from './paysCentroides'
import { COULEUR_COM } from './data'

// #RRGGBB → [r, g, b] normalisés 0..1 (couleur des points et de la lueur du globe).
const hexRgb = (hex) => {
  const n = parseInt(String(hex).replace('#', ''), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

export default function GlobeVisiteurs({ pays = [] }) {
  const canvasRef = useRef(null)
  const boiteRef = useRef(null)
  const markersRef = useRef([])
  const phiRef = useRef(0)
  const departRef = useRef(null) // position X de départ du glissement (null = pas de glissement)
  const decalRef = useRef(0) // rotation manuelle (radians) ajoutée par le glissement
  const [taille, setTaille] = useState(300)

  // Points du globe : un par pays dont on connaît le centroïde, taille selon le nombre d'actifs.
  useEffect(() => {
    const max = Math.max(1, ...pays.map((p) => p.actifs || 0))
    markersRef.current = pays
      .map((p) => {
        const c = CENTROIDES[String(p.code || '').toUpperCase()]
        return c ? { location: c, size: 0.045 + 0.06 * ((p.actifs || 0) / max) } : null
      })
      .filter(Boolean)
  }, [pays])

  // Taille du canvas selon la largeur disponible (globe net sur mobile comme sur grand écran).
  useEffect(() => {
    const el = boiteRef.current
    if (!el) return
    const mesurer = () => setTaille(Math.max(220, Math.min(380, Math.round(el.clientWidth))))
    mesurer()
    if (!('ResizeObserver' in window)) return
    const ro = new ResizeObserver(mesurer)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Création (et recréation si la taille change) du globe. Il tourne tout seul, sauf pendant
  // qu'on le fait glisser ; le décalage du doigt s'ajoute à la rotation automatique.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const couleur = hexRgb(COULEUR_COM)
    let phi = phiRef.current
    const globe = createGlobe(canvas, {
      devicePixelRatio: 2,
      width: taille * 2,
      height: taille * 2,
      phi: 0,
      theta: 0.28,
      dark: 1,
      diffuse: 1.15,
      mapSamples: 16000,
      mapBrightness: 6,
      baseColor: [0.92, 0.92, 0.96],
      markerColor: couleur,
      glowColor: [1, 0.86, 0.92],
      markers: markersRef.current,
      onRender: (state) => {
        if (departRef.current === null) { phi += 0.004; phiRef.current = phi }
        state.phi = phi + decalRef.current
        state.markers = markersRef.current
        state.width = taille * 2
        state.height = taille * 2
      }
    })
    return () => globe.destroy()
  }, [taille])

  const prendre = (e) => {
    departRef.current = e.clientX - decalRef.current * 220
    try { canvasRef.current.setPointerCapture(e.pointerId) } catch { /* capture facultative */ }
    canvasRef.current.style.cursor = 'grabbing'
  }
  const bouger = (e) => {
    if (departRef.current === null) return
    decalRef.current = (e.clientX - departRef.current) / 220
  }
  const lacher = () => {
    departRef.current = null
    if (canvasRef.current) canvasRef.current.style.cursor = 'grab'
  }

  return (
    <div ref={boiteRef} className="relative mx-auto flex w-full max-w-[380px] select-none items-center justify-center">
      <canvas
        ref={canvasRef}
        onPointerDown={prendre}
        onPointerMove={bouger}
        onPointerUp={lacher}
        onPointerLeave={lacher}
        style={{ width: taille, height: taille, maxWidth: '100%', aspectRatio: '1', cursor: 'grab', touchAction: 'pan-y' }}
        aria-label="Globe des visiteurs en direct : faites glisser pour le tourner"
      />
    </div>
  )
}
