// Vérification de sécurité de la plateforme, sans rien modifier.
//
//   npm run securite              → contrôles hors ligne (règles, site construit, en-têtes)
//   npm run securite -- --en-ligne → ajoute des lectures ANONYMES de la vraie base (code HTTP seul,
//                                    aucune donnée gardée ni affichée) et teste la fonction de connexion
//                                    avec un identifiant inexistant.
//
// Aucun test d'écriture ni d'effacement : un test destructif sur une base mal protégée l'abîmerait.
// Code de sortie 1 si un contrôle bloquant échoue (utilisable avant un déploiement).
import fs from 'node:fs'
import path from 'node:path'

const RACINE = path.resolve(path.dirname(decodeURIComponent(new URL(import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1')), '..')
const lire = (f) => fs.readFileSync(path.join(RACINE, f), 'utf8')
const BASE = 'https://max-agro-83baf-default-rtdb.firebaseio.com'
const SITE = 'https://latermitiere-app.netlify.app'
const enLigne = process.argv.includes('--en-ligne')

let echecs = 0
const ok = (m) => console.log(`  \x1b[32m✔\x1b[0m ${m}`)
const ko = (m) => { echecs++; console.log(`  \x1b[31m✘\x1b[0m ${m}`) }
const avert = (m) => console.log(`  \x1b[33m!\x1b[0m ${m}`)
const verifier = (cond, bon, mauvais, bloquant = true) => (cond ? ok(bon) : (bloquant ? ko : avert)(mauvais))

// Les fichiers de règles sont du JSON avec commentaires « // » en début de ligne.
const regles = (f) => JSON.parse(lire(f).split('\n').map((l) => l.replace(/^\s*\/\/.*$/, '')).join('\n')).rules
const lecturesPubliques = (noeud, chemin = '', acc = []) => {
  for (const [cle, val] of Object.entries(noeud || {})) {
    if (cle === '.read' && val === true) acc.push(chemin || '/')
    else if (val && typeof val === 'object') lecturesPubliques(val, `${chemin}/${cle}`, acc)
  }
  return acc
}
const ecrituresPubliques = (noeud, chemin = '', acc = []) => {
  for (const [cle, val] of Object.entries(noeud || {})) {
    if (cle === '.write' && (val === true || val === 'true')) acc.push(chemin || '/')
    else if (val && typeof val === 'object') ecrituresPubliques(val, `${chemin}/${cle}`, acc)
  }
  return acc
}

function controlerRegles(fichier, lecturesAdmises) {
  console.log(`\n· Règles : ${fichier}`)
  let r
  try { r = regles(fichier) } catch (e) { ko(`illisible : ${e.message}`); return }
  verifier(r['.read'] === false && r['.write'] === false, 'racine fermée', 'racine ouverte')
  const lect = lecturesPubliques(r)
  verifier(lect.every((c) => lecturesAdmises.includes(c)), `lectures sans compte : ${lect.length ? lect.join(', ') : 'aucune'}`,
    `lectures sans compte inattendues : ${lect.filter((c) => !lecturesAdmises.includes(c)).join(', ')}`)
  if (lect.length) avert(`encore lisibles sans compte : ${lect.join(', ')} (fermées à l'étage 2)`)
  const ecr = ecrituresPubliques(r)
  verifier(!ecr.length, 'aucune écriture sans compte', `écritures sans compte : ${ecr.join(', ')}`)
  const tp = r.tp || {}
  const sensibles = Object.keys(tp).filter((k) => /^(compta_|rh_|treso_)/.test(k))
  const sansRole = sensibles.filter((k) => !String(tp[k]['.read'] || '').includes("child('role')"))
  verifier(sensibles.length > 0 && !sansRole.length, `${sensibles.length} collections Comptabilité / RH / Trésorerie réservées par rôle`,
    `collections sensibles sans contrôle de rôle : ${sansRole.join(', ') || 'aucune trouvée'}`)
  const journal = tp.audit_global?.$entryId?.['.write'] || ''
  verifier(journal.includes('!data.exists()'), "journal d'audit en ajout seul", "journal d'audit modifiable")
  verifier(String(tp.$other?.['.write'] || '') !== 'auth != null', 'données métier cloisonnées par module',
    'données métier : tout compte connecté lit, modifie et supprime tout (cloisonnement à faire)', false)
}

console.log('\n═══ Vérification de sécurité : LA TERMITIÈRE ═══')
controlerRegles('database.rules.json', ['/tp/users', '/tp/users_secret'])
controlerRegles('database.rules.etage2.json', [])

console.log('\n· Stockage de fichiers (storage.rules)')
const stockage = lire('storage.rules')
verifier(/match \/\{allPaths=\*\*\}[\s\S]*?allow read, write: if false/.test(stockage), 'tout le reste refusé par défaut', 'pas de refus par défaut')
verifier(!/rh\/documents[\s\S]*?allow read, write: if request\.auth != null\s*&&\s*request\.resource/.test(stockage),
  'documents RH réservés par rôle', 'documents RH lisibles par tout compte connecté', false)

console.log('\n· Site construit (dist)')
const dist = path.join(RACINE, 'dist')
if (!fs.existsSync(dist)) avert('pas de dossier dist : lancez « npm run build » avant ce contrôle')
else {
  const fichiers = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? fichiers(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []))
  const code = fichiers(dist).map((f) => fs.readFileSync(f, 'utf8')).join('\n')
  const mdp = [...lire('src/core/auth.js').matchAll(/\{ login: '([^']+)', pass: '([^']+)'/g)].map((m) => m[2])
  const fuites = mdp.filter((p) => code.includes(`"${p}"`) || code.includes(`'${p}'`))
  verifier(!fuites.length, `aucun des ${mdp.length} mots de passe par défaut dans le code envoyé`, `${fuites.length} mot(s) de passe par défaut dans le code envoyé`)
  verifier(!code.includes('migration différée'), 'pas de connexion de secours dans le navigateur', 'connexion de secours encore présente')
  verifier(!/AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|"private_key"\s*:/.test(code), 'aucune clé privée dans le code envoyé', 'clé privée trouvée dans le code envoyé')
}
const ancienne = path.join(RACINE, 'public/apps/maxi-agro/index.html')
verifier(!fs.existsSync(ancienne) || !/pass:\s*'[^']+'/.test(fs.readFileSync(ancienne, 'utf8')),
  'pas d\'ancienne application avec mots de passe publiée', 'ancienne app MAXI-AGRO (public/apps) publiée avec des mots de passe en clair', false)

console.log('\n· En-têtes (netlify.toml)')
const toml = lire('netlify.toml')
for (const e of ['Strict-Transport-Security', 'X-Content-Type-Options', 'X-Frame-Options', 'Referrer-Policy']) verifier(toml.includes(e), e, `${e} absent`)
verifier(/^\s*Content-Security-Policy\s*=/m.test(toml), 'protection contre l\'injection de code (CSP) active',
  'CSP en mode observation seulement (Report-Only)', false)

if (enLigne) {
  console.log('\n· Base en ligne : lectures anonymes (code HTTP seul)')
  for (const [chemin, attendu] of [['tp/users', 'fermé à l\'étage 2'], ['tp/users_secret', 'fermé à l\'étage 2'], ['tp/projets', 'fermé'], ['tp/rh_employes', 'fermé'], ['', 'fermé']]) {
    const r = await fetch(`${BASE}/${chemin}.json?shallow=true`).catch(() => null)
    if (r) await r.arrayBuffer() // corps ignoré : aucune donnée gardée
    const code = r?.status ?? 0
    const ferme = code === 401 || code === 403
    verifier(ferme, `/${chemin} : ${code} (fermé)`, `/${chemin} : ${code} OUVERT (${attendu})`, !attendu.includes('étage 2'))
  }
  console.log('\n· Connexion serveur en ligne')
  const r = await fetch(`${SITE}/.netlify/functions/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ login: 'sonde-verification-inexistante', pass: 'x'.repeat(12) })
  }).then((x) => x.json()).catch(() => null)
  verifier(r && r.ok === false && r.error !== 'not_configured', 'la fonction de connexion répond et est configurée',
    `fonction de connexion : ${r ? r.error : 'injoignable'} (prérequis de l'étage 2)`)
}

console.log(`\n${echecs ? `\x1b[31m${echecs} contrôle(s) bloquant(s) en échec\x1b[0m` : '\x1b[32mAucun contrôle bloquant en échec\x1b[0m'}\n`)
process.exit(echecs ? 1 : 0)
