// Tuiles en verre teinté (glassmorphism) partagées par les écrans MAXI COM.
// Fond translucide à la couleur de l'accent, bordure claire, flou d'arrière-plan, reflet en haut.
// Utilisé par Dashboard.jsx, Analytics.jsx et Reseaux.jsx pour une disposition bento cohérente.

export function TuileKPI({ titre, valeur, sousTitre, icon: Icone, accent, className = '' }) {
  return (
    <div
      className={`relative overflow-hidden rounded-3xl border p-5 backdrop-blur-xl transition-shadow duration-200 ${className}`}
      style={{
        background: `linear-gradient(140deg, ${accent}24 0%, rgba(255,255,255,0.72) 62%)`,
        borderColor: `${accent}33`,
        boxShadow: '0 24px 48px -18px rgba(26,26,26,0.22), inset 0 1px 0 0 rgba(255,255,255,0.7)'
      }}
    >
      <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-2xl" style={{ background: `${accent}1f`, border: `1px solid ${accent}40` }}>
        {Icone && <Icone size={20} style={{ color: accent }} />}
      </div>
      <p className="text-sm font-medium text-gray-600">{titre}</p>
      <p className="mt-0.5 text-3xl font-extrabold leading-tight text-gray-900">{valeur}</p>
      {sousTitre && <p className="mt-0.5 truncate text-xs text-gray-500">{sousTitre}</p>}
    </div>
  )
}
