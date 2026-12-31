import axios from 'axios'
import { useSyncExternalStore } from 'react'
import api from '../services/api'
import type { Oeuvre } from '../types'
import { QUANTITE_MAX } from './commande'
import { useRequete } from './useRequete'

/**
 * Le panier de la boutique, gardé dans le navigateur.
 *
 * Seuls l'article, la taille et le nombre y sont : titres, prix et stock se
 * relisent au serveur à chaque affichage. Un prix gardé ici serait un prix périmé.
 */
export interface ArticlePanier { id: number; taille: string | null; quantite: number }

const CLE = 'panier'
let brut: string | null = null
let articles: ArticlePanier[] = []
const abonnes = new Set<() => void>()

function lire(): ArticlePanier[] {
  try {
    const garde = localStorage.getItem(CLE)
    if (garde !== brut) {
      brut = garde
      const lu: unknown = JSON.parse(garde ?? '[]')
      articles = Array.isArray(lu) ? lu.filter((a) => Number.isInteger(a?.id) && a.quantite > 0) : []
    }
  } catch { /* stockage refusé ou illisible : le panier vit le temps de la page */ }
  return articles
}

function ecrire(suite: ArticlePanier[]) {
  articles = suite
  try {
    localStorage.setItem(CLE, brut = JSON.stringify(suite))
  } catch { /* idem */ }
  abonnes.forEach((f) => f())
}

function abonner(f: () => void) {
  abonnes.add(f)
  // Un autre onglet a changé le panier.
  addEventListener('storage', f)
  return () => { abonnes.delete(f); removeEventListener('storage', f) }
}

export const usePanier = () => useSyncExternalStore(abonner, lire)

const memes = (a: ArticlePanier, id: number, taille: string | null) => a.id === id && a.taille === taille

export const nombreAuPanier = (panier: ArticlePanier[], id: number, taille: string | null) =>
  panier.find((a) => memes(a, id, taille))?.quantite ?? 0

/** `maximum` : ce que le stock permet, exemplaires déjà au panier compris. */
export function ajouterAuPanier(id: number, taille: string | null, quantite: number, maximum: number) {
  const deja = nombreAuPanier(lire(), id, taille)
  if (deja) changerQuantite(id, taille, Math.min(maximum, deja + quantite))
  else ecrire([...lire(), { id, taille, quantite }])
}

export function changerQuantite(id: number, taille: string | null, quantite: number) {
  ecrire(lire().map((a) => memes(a, id, taille) ? { ...a, quantite } : a))
}

export const retirerDuPanier = (id: number, taille: string | null) => ecrire(lire().filter((a) => !memes(a, id, taille)))

export const viderLePanier = () => ecrire([])

export interface LignePanier extends ArticlePanier {
  /** Nul quand l'article a quitté la boutique. */
  oeuvre: Oeuvre | null
  disponible: boolean
  maximum: number
}

/** Les articles choisis, avec ce que le serveur en dit maintenant. */
export function useLignes(choisis: ArticlePanier[]) {
  const ids = [...new Set(choisis.map((a) => a.id))]
  const { donnees, erreur, reessayer } = useRequete<(Oeuvre | null)[]>(
    (signal) => Promise.all(ids.map(async (id) => {
      try {
        return (await api.get<Oeuvre>(`/oeuvres/${id}`, { signal })).data
      } catch (err) {
        // Retiré de la boutique : le reste du panier doit rester lisible.
        if (axios.isAxiosError(err) && err.response?.status === 404) return null
        throw err
      }
    })),
    `panier-${ids.join('-')}`,
  )

  const lignes: LignePanier[] = choisis.map((a) => {
    const oeuvre = donnees?.find((o) => o?.id === a.id) ?? null
    const stock = oeuvre?.tailles?.length ? oeuvre.tailles.find((x) => x.nom === a.taille)?.stock ?? 0 : oeuvre?.stock ?? 0
    const disponible = oeuvre?.statut === 'publiee' && stock > 0
    const maximum = Math.min(QUANTITE_MAX, stock)
    return { ...a, oeuvre, disponible, maximum, quantite: disponible ? Math.min(a.quantite, maximum) : a.quantite }
  })

  return {
    lignes,
    /** Retirer un article relance la requête : l'écran garde ce qu'il a déjà. */
    chargement: !donnees && !erreur,
    erreur,
    reessayer,
    sousTotal: lignes.reduce((somme, l) => somme + (l.disponible && l.oeuvre ? l.oeuvre.prix * l.quantite : 0), 0),
  }
}
