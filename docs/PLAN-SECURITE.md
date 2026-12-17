# Plan de sécurité : LA TERMITIÈRE

Revue du 2026-12-17. Approche : chercher les failles comme un attaquant, corriger comme un défenseur, sans jamais abîmer les vraies données.

Contrôle automatique à relancer à tout moment :

```powershell
npm run securite
```

Ajouter `-- --en-ligne` pour tester aussi la vraie base (lectures anonymes, code HTTP seul, aucune écriture).

## Déjà corrigé (dans le code, rien de déployé)

| Faille | Correctif |
|---|---|
| Connexion de secours dans le navigateur (vérification du mot de passe côté client, usurpation possible d'un compte sans compte Firebase) | Retirée du site déployé : la connexion passe uniquement par la fonction serveur. Le repli ne sert plus qu'en développement local. `src/core/auth.js` |
| 11 mots de passe par défaut envoyés dans le code du site | Liste vide en production ; comptes de démonstration et amorçage en développement local seulement. `src/core/auth.js` |
| Ancienne application MAXI-AGRO publiée avec mots de passe en clair et clé Firebase | Déplacée hors du site vers `archives/maxi-agro-ancienne-app`. Config nettoyée (`vite.config.js`, `netlify.toml`). |
| Mise en cadre du site (clickjacking) | `X-Frame-Options` passé de `SAMEORIGIN` à `DENY`. |

Vérifié : le site se construit, le code envoyé ne contient plus aucun des 11 mots de passe ni la connexion de secours, la page tourne toujours.

## À confirmer par le propriétaire (console Firebase et Netlify)

1. **Inscription Firebase** : dans la console Firebase, vérifier que la création de compte en libre-service est DÉSACTIVÉE. Sinon n'importe qui peut se créer un compte avec la clé publique du site et lire presque toutes les données.
2. **Connexion serveur** : sur Netlify, vérifier que `FIREBASE_SERVICE_ACCOUNT` est bien saisi (directement sur Netlify, jamais dans le code). `npm run securite -- --en-ligne` le teste.

## À déployer après test (ferme le dernier accès public)

3. **Règles étage 2** (`database.rules.etage2.json`, régénérées depuis les règles en ligne) : ferment la lecture de `users` et `users_secret` aux visiteurs non connectés. Prérequis : le point 2 doit fonctionner (sinon tout le monde est bloqué dehors). Test conseillé : se connecter, puis `firebase deploy --only database`, puis reconnecter un compte de chaque rôle. `firebase.json` pointe encore sur l'étage 1.

## Grand chantier à planifier

4. **Cloisonnement par module dans la base.** Aujourd'hui, à part Comptabilité, RH et Trésorerie, tout compte connecté peut lire, modifier et supprimer toutes les données métier depuis la console du navigateur. Les interdictions d'interface (agent sans bouton Supprimer, directeur en lecture seule) ne sont pas appliquées au niveau de la base. À faire : des règles par collection et par rôle, module par module, avec test de chaque rôle avant déploiement.

## Moindre priorité

5. **Protection contre l'injection de code (CSP)** : encore en mode observation. L'activer après quelques jours de console propre (exports PDF, Excel, reCAPTCHA). Viser le retrait de `'unsafe-inline'`.
6. **Dépendances vulnérables** (`npm audit`) : `jspdf` (critique), `xlsx`, `firebase`, `react-router`. Les corriger demande des montées de version majeures : à traiter à part, avec test des exports et de la connexion.
7. **Documents RH dans Storage** : les règles `rh/documents` laissent lire tout compte connecté, MAIS l'application ne s'en sert pas (les fichiers sont stockés en base64 dans les collections `rh_*`, déjà protégées par rôle). À fermer le jour où Storage serait vraiment utilisé.
8. **Blocage des essais de connexion** : gardé en mémoire du serveur, se remet à zéro facilement. Renforcer si des attaques par mot de passe apparaissent.

## Déjà bon

Journal d'audit en ajout seul (ni modifié ni effacé), impossibilité de changer son propre rôle, fonctions d'envoi (e-mail, push, WhatsApp) et demandes d'accès protégées par jeton et limitées contre les abus, mots de passe salés (PBKDF2, 100 000 itérations), clé Firebase publique (non secrète).
