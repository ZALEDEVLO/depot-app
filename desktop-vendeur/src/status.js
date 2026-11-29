'use strict';
const reason = new URLSearchParams(window.location.search).get('reason');
const messages = {
  blocked: ['Accès réservé à l’espace vendeur', 'Cette destination n’est pas autorisée dans cette application. Utilisez votre compte vendeur. Le menu Application permet d’effacer la session locale si vous avez utilisé un autre compte.'],
  server: ['Le site est temporairement indisponible', 'Le serveur a renvoyé une erreur. Réessayez plus tard. Aucune opération n’est répétée par cet écran.'],
  reset: ['Effacement de la session locale', 'Veuillez patienter. Aucune donnée du dépôt n’est supprimée.']
};
if (messages[reason]) {
  document.getElementById('title').textContent = messages[reason][0];
  document.getElementById('message').textContent = messages[reason][1];
}
if (reason === 'reset') document.getElementById('retry').hidden = true;
