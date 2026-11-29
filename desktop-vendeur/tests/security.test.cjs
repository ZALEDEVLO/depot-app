'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ORIGIN, START_URL, LOGIN_URL, trustedRemote, sellerNavigation, localPage, resourceAllowed } = require('../src/security.cjs');
const local = 'file:///C:/prototype/src/status.html';
const css = 'file:///C:/prototype/src/status.css';
test('demarrage vendeur HTTPS sur le domaine attendu', () => {
  assert.equal(START_URL, ORIGIN + '/vendeur/tableau-de-bord');
  assert.equal(LOGIN_URL, ORIGIN + '/connexion');
});
for (const route of ['/', '/connexion', '/connexion?retour=%2Fvendeur%2Fproduits', '/vendeur', '/vendeur/produits', '/vendeur/commandes/123', '/vendeur/clients', '/vendeur/categories']) {
  test('autorise la navigation ' + route, () => assert.equal(sellerNavigation(ORIGIN + route), true));
}
for (const route of ['/catalogue', '/panier', '/commandes', '/admin/', '/api/comptes/profil/', '/vendeur-externe', '/connexion-piege']) {
  test('refuse la navigation ' + route, () => assert.equal(sellerNavigation(ORIGIN + route), false));
}
for (const url of ['http://depot-mamadou.pythonanywhere.com/connexion', ORIGIN + '.evil.test/connexion', 'https://evil.test/connexion', 'https://depot-mamadou.pythonanywhere.com@evil.test/connexion', 'https://user@depot-mamadou.pythonanywhere.com/connexion', 'javascript:alert(1)', 'file:///C:/Windows/win.ini', 'data:text/html,test', 'not a url']) {
  test('refuse origine ou protocole ' + url, () => assert.equal(sellerNavigation(url), false));
}
test('les API et medias du domaine restent des ressources autorisees', () => {
  assert.equal(resourceAllowed(ORIGIN + '/api/comptes/session-web/', 'xhr', [local, css]), true);
  assert.equal(resourceAllowed(ORIGIN + '/media/photo.png', 'image', [local, css]), true);
  assert.equal(trustedRemote(ORIGIN + '/api/'), true);
});
test('refuse les ressources reseau externes et HTTP', () => {
  assert.equal(resourceAllowed('https://evil.test/code.js', 'script', [local, css]), false);
  assert.equal(resourceAllowed('http://depot-mamadou.pythonanywhere.com/code.js', 'script', [local, css]), false);
});
test('refuse iframe et websocket meme sur le domaine', () => {
  assert.equal(resourceAllowed(START_URL, 'subFrame', [local, css]), false);
  assert.equal(resourceAllowed(ORIGIN + '/ws', 'webSocket', [local, css]), false);
});
test('seule la page locale de diagnostic peut devenir la page principale', () => {
  assert.equal(localPage(local + '?reason=network', local), true);
  assert.equal(localPage(css, local), false);
  assert.equal(localPage('file:///C:/Windows/win.ini', local), false);
  assert.equal(localPage('https://evil.test/status.html', local), false);
});
test('seuls les fichiers locaux explicitement listes sont servis', () => {
  assert.equal(resourceAllowed(local + '?reason=blocked', 'mainFrame', [local, css]), true);
  assert.equal(resourceAllowed(css, 'stylesheet', [local, css]), true);
  assert.equal(resourceAllowed('file:///C:/Windows/win.ini', 'other', [local, css]), false);
});
test('apercus photo blob limites au domaine et aux images', () => {
  assert.equal(resourceAllowed('blob:' + ORIGIN + '/123', 'image', [local]), true);
  assert.equal(resourceAllowed('blob:' + ORIGIN + '/123', 'script', [local]), false);
  assert.equal(resourceAllowed('blob:https://evil.test/123', 'image', [local]), false);
});
test('configuration Electron sans integration Node et sans preload', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/main.cjs'), 'utf8');
  for (const expected of ['nodeIntegration: false', 'contextIsolation: true', 'sandbox: true', 'webSecurity: true', 'devTools: false', "action: 'deny'", 'did-navigate-in-page']) assert.ok(source.includes(expected));
  assert.ok(!/preload\s*:/.test(source));
  assert.ok(!source.includes('executeJavaScript('));
  assert.ok(!source.includes('ignore-certificate-errors'));
});
test('aucune dependance runtime ni module de mise a jour automatique', () => {
  const pkg = require('../package.json');
  assert.equal(pkg.private, true);
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.devDependencies.electron, '45.4.1');
});
