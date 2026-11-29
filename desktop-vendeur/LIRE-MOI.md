# NAFORE DIAMA — Vendeur : prototype 0.1.0

Ce lot ajoute uniquement le dossier desktop-vendeur. Aucun installateur final,
aucun changement du backend, aucune modification Angular/Android.
Le compte vendeur se connecte au vrai site : les ecritures sont reelles.

## Demarrage sur le PC de developpement

Depuis desktop-vendeur :

    npm install
    npm run check
    npm test
    npm start

Electron est fixe a 45.4.1. npm install genere package-lock.json : le conserver
et le versionner lors du commit cible. Pour les installations suivantes,
utiliser npm ci avec le fichier de verrouillage.
Ne pas lancer npm audit fix --force. Ne pas installer les dependances dans frontend.

## Perimetre

- Connexion web existante, aucune route d'authentification ajoutee.
- Domaine HTTPS unique, session dediee au prototype.
- Node desactive pour la page, sandbox et contextIsolation actifs, aucun preload/IPC.
- Fenetres secondaires, telechargements et permissions supplementaires refuses.
- Les controles de role/requetes metier du backend restent indispensables.
  La limitation des URL du prototype n'est pas une preuve de role vendeur.
- Menu Application : tableau de bord, recharger, effacer la session locale, quitter.
- L'effacement local n'invalide pas les sessions serveur des autres appareils.
- Ecran local lors d'un echec de chargement principal ou d'une URL interdite.
  Les erreurs API apres chargement restent gerees par le site existant.
- Pas de relance automatique des requetes metier, pas de mode hors connexion.
- Pas d'installateur, pas de signature Windows, pas d'auto-update a ce stade.
- Aucun secret ne doit etre ajoute au dossier.

## Verification manuelle necessaire

1. Ouvrir le prototype et se connecter avec le compte vendeur.
2. Lire tableau de bord, produits, categories, commandes, clients et compte.
3. Verifier photos, navigation et boutons de retour sans modifier de commande reelle.
4. Se deconnecter via le site puis se reconnecter.
5. Fermer/reouvrir et constater la restauration ou non de session, sans la supposer.
6. Couper Internet, utiliser Application > Recharger : verifier l'ecran local.
7. Retablir Internet puis Reessayer. Ne pas tester une ecriture pendant la coupure.
8. Verifier le menu Effacer la session locale si necessaire.
9. Verifier qu'un compte client n'ouvre pas les rubriques vendeur.

Les tests Node concernent la politique d'URL et quelques invariants de source.
Ils ne remplacent pas un test Electron reel ni un audit de securite complet.
Les gardes fournis du frontend ne prouvent pas a eux seuls les droits backend.
Les pages distantes et la dependance Electron doivent rester maintenues.

## Publication ulterieure

Apres validation : installateur Windows adapte a l'architecture du PC vendeur,
signature Windows, metadonnees de version et endpoint de telechargement reserve
au vendeur, puis carte Application de bureau dans son compte web.
Ne jamais inclure les suppressions du lot Android dans ce commit.
