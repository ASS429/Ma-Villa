/**
 * Les petites versions d'une photo, à étaler sur la balise `<img>` : le
 * navigateur prend celle qui suffit à la place où il la dessine. Préparées par
 * `passetemps:preparer-les-tailles`, quelques minutes après l'envoi ; avant,
 * rien, et la photo entière est servie.
 *
 * `sizes` : la largeur affichée. `entiere` : là où la photo se regarde en
 * grand, l'originale reste proposée aux écrans qui peuvent la montrer.
 */
export function petitesTailles(
  photo: { url: string; tailles?: boolean | null },
  sizes: string,
  { entiere = false } = {},
): { srcSet?: string; sizes?: string } {
  if (!photo.tailles) return {}

  const versions = [480, 960].map((largeur) => `${photo.url}.${largeur}.webp ${largeur}w`)
  if (entiere) versions.push(`${photo.url} 2000w`)
  return { srcSet: versions.join(', '), sizes }
}
