// Dessins du cycle de culture (stade 0 à 4) : sol préparé, levée, jeune plant, plant mûr avec son épi, sac de récolte.
// Même lumière que les volailles (en haut à gauche) : dégradés, nervures des feuilles, grains de l'épi.
import { useId } from 'react'

function Sol({ u }) {
  return (
    <g>
      <ellipse cx="60" cy="108" rx="46" ry="5" fill="#000" opacity=".13" />
      <path d="M12 106C26 92 46 88 60 88C76 88 96 93 108 106Z" fill={`url(#${u}s)`} />
      <path d="M22 101C34 95 46 93 58 93M64 93C78 93 90 96 100 102M30 104C42 100 52 99 62 99M70 99C80 100 88 101 96 104" stroke="#3f2613" strokeWidth="1.2" fill="none" opacity=".45" strokeLinecap="round" />
      <path d="M24 98C36 92 48 90 58 90M66 90C78 90 90 93 98 99" stroke="#c99a68" strokeWidth=".9" fill="none" opacity=".6" />
      <circle cx="36" cy="101" r="1.6" fill="#8a6a4e" /><circle cx="84" cy="100" r="1.2" fill="#8a6a4e" /><circle cx="74" cy="104" r="1" fill="#6d4f35" />
    </g>
  )
}

// Feuille longue et arquée, à la manière du maïs : `d` = forme, nervure centrale claire.
function Feuille({ u, d, nervure }) {
  return (
    <g>
      <path d={d} fill={`url(#${u}f)`} />
      <path d={nervure} stroke="#c8f0b0" strokeWidth=".8" fill="none" opacity=".75" strokeLinecap="round" />
    </g>
  )
}

function Levee({ u }) {
  return (
    <g>
      <ellipse cx="60" cy="92" rx="3.4" ry="2.4" fill="#d9b673" />
      <path d="M60 92C60 86 60 82 61 77" stroke="#5aa845" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <Feuille u={u} d="M61 79C54 71 44 70 40 74C46 79 54 81 61 79Z" nervure="M60 78.5C54 75 48 74 43 74.5" />
      <Feuille u={u} d="M61 78C66 69 76 66 81 69C76 75 68 79 61 78Z" nervure="M62 77.5C67 73 73 70 78 69.5" />
    </g>
  )
}

function JeunePlant({ u }) {
  return (
    <g>
      <path d="M60 92L60 52" stroke="#4c9e3f" strokeWidth="4" strokeLinecap="round" />
      <Feuille u={u} d="M60 84C48 76 34 76 24 84C36 84 48 86 60 88Z" nervure="M59 85C48 81 38 80 28 83" />
      <Feuille u={u} d="M60 76C72 66 88 66 98 74C86 74 72 78 60 81Z" nervure="M61 77.5C72 72 84 70 94 73" />
      <Feuille u={u} d="M60 66C50 56 38 52 30 56C40 60 50 66 60 70Z" nervure="M59 68C50 61 42 57 33 56.5" />
      <Feuille u={u} d="M60 58C66 46 76 40 84 42C76 48 68 56 61 62Z" nervure="M61 60C67 52 74 46 81 43" />
      <path d="M60 54C58 46 59 40 62 36C63 42 62 48 60 54Z" fill="#7cc95f" />
    </g>
  )
}

function PlantMur({ u }) {
  return (
    <g>
      <path d="M60 94L60 20" stroke="#4c9e3f" strokeWidth="4.5" strokeLinecap="round" />
      <Feuille u={u} d="M60 88C46 80 30 82 20 92C34 90 48 90 60 92Z" nervure="M59 89.5C47 86 35 87 24 91" />
      <Feuille u={u} d="M60 78C74 68 92 70 102 80C88 78 74 80 60 84Z" nervure="M61 80C74 74 88 74 98 78.5" />
      <Feuille u={u} d="M60 60C48 50 34 50 24 58C36 58 48 62 60 66Z" nervure="M59 63C48 57 38 55 28 57" />
      <Feuille u={u} d="M60 44C70 32 84 30 92 34C82 38 72 44 61 50Z" nervure="M61 47C70 39 80 35 89 34.5" />
      {/* Panicule au sommet */}
      <path d="M60 22L54 8M60 22L60 5M60 22L66 8M60 22L50 14M60 22L70 14" stroke="#d8b35a" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M54 8l-1-3M66 8l1-3M60 5V2" stroke="#b78d34" strokeWidth="1.2" strokeLinecap="round" />
      {/* Épi entrouvert : spathes vertes, grains dorés, soies */}
      <g transform="rotate(-18 72 62)">
        <ellipse cx="72" cy="62" rx="6.5" ry="15" fill={`url(#${u}e)`} />
        <g fill="#b8860b" opacity=".45">
          {[50, 55, 60, 65, 70].map((y) => [68, 72, 76].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.2" />))}
        </g>
        <path d="M65 74C62 62 64 52 68 46C66 58 68 68 72 77Z" fill="#6cbf4f" />
        <path d="M79 74C82 62 80 52 76 46C78 58 76 68 72 77Z" fill="#4fa23c" />
        <path d="M72 47C70 41 71 37 74 34M72 47C73 41 76 38 79 37" stroke="#a8643a" strokeWidth=".9" fill="none" />
      </g>
    </g>
  )
}

function SacRecolte({ u }) {
  return (
    <g>
      <ellipse cx="60" cy="106" rx="40" ry="5" fill="#000" opacity=".14" />
      <path d="M34 48C30 66 30 90 36 102C50 106 70 106 84 102C90 90 90 66 86 48C76 52 44 52 34 48Z" fill={`url(#${u}j)`} />
      <path d="M38 60C52 63 68 63 82 60M37 74C52 77 68 77 83 74M37 88C52 91 68 91 83 88" stroke="#8b6534" strokeWidth=".8" fill="none" opacity=".55" />
      <path d="M46 52V102M60 53V104M74 52V102" stroke="#8b6534" strokeWidth=".6" opacity=".35" />
      {/* Épis qui dépassent du sac */}
      {[[46, 40, -20], [60, 34, 0], [74, 40, 20]].map(([x, y, r]) => (
        <g key={x} transform={`rotate(${r} ${x} ${y + 12})`}>
          <ellipse cx={x} cy={y} rx="6" ry="13" fill={`url(#${u}e)`} />
          <path d={`M${x - 3} ${y - 8}v16M${x} ${y - 10}v20M${x + 3} ${y - 8}v16`} stroke="#b8860b" strokeWidth=".7" opacity=".5" />
        </g>
      ))}
      <path d="M32 48C44 54 76 54 88 48" stroke="#6e4c22" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <ellipse cx="92" cy="101" rx="9" ry="4" fill={`url(#${u}e)`} transform="rotate(-12 92 101)" />
      <ellipse cx="26" cy="102" rx="8" ry="3.6" fill={`url(#${u}e)`} transform="rotate(10 26 102)" />
    </g>
  )
}

// `stade` : 0 sol préparé, 1 levée, 2 jeune plant, 3 plant mûr (récolte), 4 sac de récolte (vente).
export default function PlanteDessin({ stade, className = '', titre }) {
  const u = `c${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  return (
    <svg viewBox="4 0 112 114" className={className} role={titre ? 'img' : undefined} aria-label={titre} aria-hidden={titre ? undefined : 'true'}>
      <defs>
        <linearGradient id={`${u}s`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#a8784a" /><stop offset="1" stopColor="#5b3a1e" /></linearGradient>
        <linearGradient id={`${u}f`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8fdc6e" /><stop offset=".6" stopColor="#3f9c3a" /><stop offset="1" stopColor="#24702c" /></linearGradient>
        <linearGradient id={`${u}e`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fde58a" /><stop offset=".55" stopColor="#f2c235" /><stop offset="1" stopColor="#c8901a" /></linearGradient>
        <linearGradient id={`${u}j`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#e6cc9a" /><stop offset=".6" stopColor="#c9a466" /><stop offset="1" stopColor="#9c7540" /></linearGradient>
      </defs>
      {stade >= 4 ? <SacRecolte u={u} /> : (
        <>
          <Sol u={u} />
          {stade === 1 && <Levee u={u} />}
          {stade === 2 && <JeunePlant u={u} />}
          {stade === 3 && <PlantMur u={u} />}
        </>
      )}
    </svg>
  )
}
