export function versionPlusRecente(disponible: string, installee: string): boolean {
  const lire = (version: string): number[] => version.trim().split('.').map((partie) => Number.parseInt(partie, 10));
  const a = lire(disponible);
  const b = lire(installee);
  if ([...a, ...b].some((nombre) => Number.isNaN(nombre))) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x > y;
  }
  return false;
}
