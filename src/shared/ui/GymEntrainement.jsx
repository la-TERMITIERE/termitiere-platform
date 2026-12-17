// Personne qui s'entraîne dans la salle : squat puis développé avec la barre.
// Animation SVG native (poses interpolées), affichée pendant le chargement de MAXI Gym.
const PEAU = '#8d5a3b'
const FONCE = '#1f2937'
const DUREE = '1.9s'

// Déroulé d'une répétition : en bas (pause), montée, en haut (pause), descente.
const TEMPS = '0;0.1;0.26;0.42;0.62;0.8;1'
const COURBES = ['0 0 1 1', '0.45 0 1 1', '0 0 0.35 1', '0 0 1 1', '0.45 0 1 1', '0 0 0.55 1'].join(';')
const suite = (bas, milieu, haut) => [bas, bas, milieu, haut, haut, milieu, bas].join(';')

// Poses [en bas, à mi-course, en haut]
const CUISSES = ['M93 108L78 112M107 108L122 112', 'M93 100L82 112M107 100L118 112', 'M93 92L89 111M107 92L111 111']
const MOLLETS = ['M78 112L88 130M122 112L112 130', 'M82 112L88 130M118 112L112 130', 'M89 111L88 130M111 111L112 130']
const BUSTE = ['M88 81H112L108 106H92Z', 'M88 72H112L108 98H92Z', 'M88 63H112L108 90H92Z']
const BRAS = [
  'M87 82L72 96L78 80M113 82L128 96L122 80',
  'M87 73L69 68L78 54M113 73L131 68L122 54',
  'M87 64L77 46L80 27M113 64L123 46L120 27'
]
const TETE = ['0 18', '0 9', '0 0']
const BARRE = ['0 53', '0 26.5', '0 0']

function Pose({ poses, calme, type }) {
  if (calme) return null
  const commun = { dur: DUREE, repeatCount: 'indefinite', calcMode: 'spline', keyTimes: TEMPS, keySplines: COURBES, values: suite(...poses) }
  return type
    ? <animateTransform attributeName="transform" type={type} {...commun} />
    : <animate attributeName="d" {...commun} />
}

export default function GymEntrainement({ couleur = '#E8850F' }) {
  // Appareil réglé pour réduire les animations : la personne reste immobile, barre en haut.
  const calme = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const trait = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' }

  return (
    <svg viewBox="0 0 200 144" width="260" height="187" role="img" aria-label="Une personne s'entraîne à la salle de sport">
      {/* La salle : grand miroir, sol, haltères rangés, kettlebell */}
      <rect x="10" y="8" width="180" height="124" rx="12" fill={couleur} opacity="0.08" />
      <path d="M26 46L58 16M30 62L44 49M150 70L180 40" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity="0.9" />
      <path d="M67 8V132M133 8V132" stroke={couleur} strokeWidth="1" opacity="0.18" />
      <rect x="10" y="130" width="180" height="8" rx="4" fill={FONCE} opacity="0.14" />
      <g stroke={FONCE} strokeLinecap="round" opacity="0.55">
        <path d="M160 130V100M186 130V100M158 112H188M158 126H188" strokeWidth="2.5" />
        {[165, 177].map((x) => [108, 122].map((y) => (
          <path key={`${x}-${y}`} d={`M${x} ${y - 3}v6M${x + 6} ${y - 3}v6M${x} ${y}h6`} strokeWidth="3" />
        )))}
      </g>
      <g opacity="0.55">
        <circle cx="28" cy="122" r="8" fill={FONCE} />
        <path d="M23 117q0-10 5-10t5 10" fill="none" stroke={FONCE} strokeWidth="3" strokeLinecap="round" />
      </g>
      <ellipse cx="100" cy="132" rx="34" ry="3.5" fill={FONCE} opacity="0.22" />

      {/* La personne */}
      <path d={MOLLETS[2]} stroke={PEAU} strokeWidth="8" {...trait}><Pose poses={MOLLETS} calme={calme} /></path>
      <path d={CUISSES[2]} stroke={FONCE} strokeWidth="11" {...trait}><Pose poses={CUISSES} calme={calme} /></path>
      <path d="M82 131h10M108 131h10" stroke={couleur} strokeWidth="6" {...trait} />
      <path d={BUSTE[2]} fill={couleur} stroke={couleur} strokeWidth="6" strokeLinejoin="round"><Pose poses={BUSTE} calme={calme} /></path>
      <g>
        <Pose poses={TETE} calme={calme} type="translate" />
        <path d="M100 56V63" stroke={PEAU} strokeWidth="7" {...trait} />
        <circle cx="100" cy="49" r="10" fill={PEAU} />
        <path d="M90 49C89 34 111 34 110 49C106 43 94 43 90 49Z" fill={FONCE} />
        <path d="M91 45Q100 41 109 45" stroke="#fff" strokeWidth="2.5" {...trait} />
        <path d="M96 50h.01M104 50h.01" stroke={FONCE} strokeWidth="2.4" {...trait} />
        <path d="M96.5 54.5q3.5 2.5 7 0" stroke={FONCE} strokeWidth="1.4" {...trait} />
      </g>
      <path d={BRAS[2]} stroke={PEAU} strokeWidth="7" {...trait}><Pose poses={BRAS} calme={calme} /></path>

      {/* La barre et ses disques, tenue à deux mains */}
      <g>
        <Pose poses={BARRE} calme={calme} type="translate" />
        <path d="M46 27H154" stroke="#64748b" strokeWidth="3.5" strokeLinecap="round" />
        <rect x="56" y="14" width="7" height="26" rx="3" fill={FONCE} />
        <rect x="137" y="14" width="7" height="26" rx="3" fill={FONCE} />
        <rect x="49" y="19" width="6" height="16" rx="3" fill={couleur} />
        <rect x="145" y="19" width="6" height="16" rx="3" fill={couleur} />
        <path d="M78 27h4M118 27h4" stroke={PEAU} strokeWidth="8" strokeLinecap="round" />
      </g>
    </svg>
  )
}
