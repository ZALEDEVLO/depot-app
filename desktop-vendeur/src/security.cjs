'use strict';
const ORIGIN = 'https://depot-mamadou.pythonanywhere.com';
const START_URL = ORIGIN + '/vendeur/tableau-de-bord';
const LOGIN_URL = ORIGIN + '/connexion';
function parsed(value) {
  try { return new URL(value); } catch { return null; }
}
function trustedRemote(value) {
  const u = parsed(value);
  return !!u && u.origin === ORIGIN && u.protocol === 'https:' && !u.username && !u.password;
}
function sellerNavigation(value) {
  if (!trustedRemote(value)) return false;
  const pathname = parsed(value).pathname;
  return pathname === '/' || /^\/connexion\/?$/.test(pathname) || /^\/vendeur(?:\/|$)/.test(pathname);
}
function localPage(value, statusURL) {
  const u = parsed(value);
  if (!u || !statusURL) return false;
  const expected = parsed(statusURL);
  return u.protocol === 'file:' && u.host === expected.host && u.pathname === expected.pathname;
}
function resourceAllowed(value, type, localAssets) {
  if (type === 'subFrame' || type === 'webSocket') return false;
  const u = parsed(value);
  if (!u) return false;
  if (u.protocol === 'https:') return trustedRemote(value);
  if (u.protocol === 'file:') return localAssets.some(asset => {
    const expected = parsed(asset);
    return u.host === expected.host && u.pathname === expected.pathname;
  });
  if (u.protocol === 'blob:') return u.origin === ORIGIN && type === 'image';
  return false;
}
module.exports = { ORIGIN, START_URL, LOGIN_URL, trustedRemote, sellerNavigation, localPage, resourceAllowed };
