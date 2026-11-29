'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const pkg = require('../package.json');
const config = require('../electron-builder.json');
const main = fs.readFileSync(path.join(root, 'src/main.cjs'), 'utf8');
test('nom commercial exact NAFORE DIAMA', () => {
  assert.equal(pkg.productName, 'NAFORE DIAMA');
  assert.equal(config.productName, 'NAFORE DIAMA');
  assert.equal(config.nsis.shortcutName, 'NAFORE DIAMA');
  assert.ok(main.includes("const TITLE = 'NAFORE DIAMA';"));
  assert.ok(main.includes("app.setName('NAFORE DIAMA');"));
});
test('version de test 0.3.0 et nom de fichier distinct', () => {
  assert.equal(pkg.version, '0.3.0');
  assert.equal(config.win.artifactName, 'NAFORE-DIAMA-${version}-${arch}-Setup.${ext}');
  assert.ok(main.includes('Version de test non signee'));
});
test('icone embarquee et identifiant de mise a niveau conserve', () => {
  assert.equal(config.win.icon, 'build/icon.png');
  assert.ok(config.extraResources.some(r => r.from === 'build/icon.png' && r.to === 'icon.png'));
  assert.equal(config.appId, 'com.zaledev.nafore.vendeur.prototype');
});
test('aucun diagnostic temporaire dans le code diffuse', () => {
  assert.ok(!main.includes('DIAG-SESSION-WEB'));
});
