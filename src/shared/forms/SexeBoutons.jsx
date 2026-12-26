// Boutons Masculin / Féminin pour renseigner le sexe d'une personne (sert à la civilité M. / Mme :
// vœux, documents…). Utilisé par l'onglet Utilisateurs, le module RH et les demandes d'accès.
// Valeurs : 'M' (masculin) ou 'F' (féminin) ; recliquer le bouton actif remet à « non précisé » ('').
const OPTIONS = [
  { id: 'M', label: 'Masculin', symbole: '♂', couleur: '#2563eb' },
  { id: 'F', label: 'Féminin', symbole: '♀', couleur: '#db2777' }
]

export default function SexeBoutons({ value, onChange, className = '' }) {
  return (
    <div className={`grid grid-cols-2 gap-2 ${className}`}>
      {OPTIONS.map((s) => {
        const actif = value === s.id
        return (
          <button
            key={s.id} type="button" aria-pressed={actif} onClick={() => onChange(actif ? '' : s.id)}
            className={`inline-flex items-center justify-center gap-2 rounded-2xl border px-3 py-2.5 text-sm font-extrabold transition-all duration-200 active:scale-95 ${actif ? 'border-white/60 text-white shadow-[0_8px_18px_-8px_rgba(0,0,0,0.45)]' : 'border-gray-200 bg-white/70 text-gray-600 hover:-translate-y-0.5 hover:bg-white dark:border-white/10 dark:bg-white/5 dark:text-gray-300'}`}
            style={actif ? { background: `linear-gradient(135deg, ${s.couleur}, ${s.couleur}cc)` } : undefined}
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full text-base leading-none"
              style={actif ? { background: 'rgba(255,255,255,0.22)' } : { background: `linear-gradient(135deg, ${s.couleur}, ${s.couleur}cc)`, color: '#fff' }}>
              {s.symbole}
            </span>
            {s.label}
          </button>
        )
      })}
    </div>
  )
}
