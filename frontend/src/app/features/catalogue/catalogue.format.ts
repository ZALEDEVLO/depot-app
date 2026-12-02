export function formaterPrix(valeur: string): string {
  const nombre = Number(valeur);
  if (!Number.isFinite(nombre)) {
    return valeur;
  }
  const texte = new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
    .format(nombre)
    .replace(/\u202f/g, '\u00a0');
  return `${texte}\u00a0FCFA`;
}
