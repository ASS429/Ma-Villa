import { AxiosError, type AxiosResponse } from 'axios'
import { afterEach, expect, test, vi } from 'vitest'
import { evenementIcal } from '../src/lib/calendrier'
import { lienAppel, lienWhatsApp } from '../src/lib/contact'
import { messageErreur } from '../src/lib/erreurs'
import { ajouterJours, dateCourte, dateNumerique, depuis, fcfa, nuits, periode } from '../src/lib/format'
import { modeReservation } from '../src/lib/ouverture'
import { versPage } from '../src/lib/page'
import { ajouterAuPanier } from '../src/lib/panier'
import { petitesTailles } from '../src/lib/photo'
import { lireProvenance } from '../src/lib/provenance'
import { retenirVoeu, voeuAFaire } from '../src/lib/voeu'

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

const espaces = (t: string) => t.replace(/\s/g, ' ')

test('une date de séjour ne dépend pas du pays d’où on la lit', () => {
  // Ce que sert l'API : minuit à Dakar, encore la veille à New York.
  for (const jour of ['2026-08-12', '2026-08-12T00:00:00.000000Z']) {
    expect(dateCourte(jour)).toBe('12 août 2026')
    expect(dateNumerique(jour)).toBe('12/08/2026')
  }
  expect(periode('2026-08-12', '2026-08-17')).toBe('12 – 17 août 2026')
  expect(periode('2026-09-01', '2026-09-03')).toBe('1 – 03 sept. 2026')
  expect(periode('2026-08-30', '2026-09-02', 'en')).toBe('30 Aug – 02 Sept 2026')
  expect(nuits('2027-03-13', '2027-03-15')).toBe(2)
  expect(ajouterJours('2026-12-31', 1)).toBe('2027-01-01')
})

test('le temps écoulé se dit en clair, puis redevient une date', () => {
  vi.useFakeTimers({ now: new Date('2026-08-20T12:00:00Z') })
  expect(depuis('2026-08-20T11:59:30Z')).toBe("à l'instant")
  expect(depuis('2026-08-20T09:00:00Z')).toBe('3 h')
  expect(depuis('2026-08-19T09:00:00Z', 'en')).toBe('yesterday')
  expect(depuis('2026-08-01T00:00:00Z')).toBe('1 août')
})

test('un montant absent n’est pas zéro', () => {
  expect(espaces(fcfa(1055833))).toBe('1 055 833 FCFA')
  expect(espaces(fcfa('50000.00'))).toBe('50 000 FCFA')
  expect(fcfa(0)).toBe('0 FCFA')
  expect(fcfa(null)).toBe('—')
})

function refus(status: number, data: unknown) {
  return new AxiosError('x', undefined, undefined, undefined, { status, data } as AxiosResponse)
}

test('le message du serveur passe avant le nôtre, sauf les phrases toutes faites de Laravel', () => {
  expect(messageErreur(refus(422, { message: 'Global', errors: { nom: ['Donnez un nom.'] } }))).toBe('Donnez un nom.')
  expect(messageErreur(refus(409, { message: 'Ces dates sont prises.' }))).toBe('Ces dates sont prises.')
  expect(messageErreur(refus(429, { message: 'Too Many Attempts.' }))).toBe('Trop de tentatives. Patientez un instant.')
  expect(messageErreur(refus(500, { message: 'Server Error' }))).toContain('momentanément indisponible')
  expect(messageErreur(new AxiosError('x', 'ECONNABORTED'))).toContain('trop de temps')
  vi.stubGlobal('navigator', { onLine: false })
  expect(messageErreur(new AxiosError('x'))).toContain('hors ligne')
})

test('une annonce des associés reste au contact quand le reste est ouvert', () => {
  const associee = { encaisse_par_la_plateforme: true }
  expect(modeReservation({ ouvertes: false }, associee)).toBe('suspendue')
  expect(modeReservation({ ouvertes: true }, associee)).toBe('equipe')
  expect(modeReservation({ ouvertes: true, associes_ouvertes: true }, associee)).toBe('en_ligne')
  expect(modeReservation({ ouvertes: true }, {})).toBe('en_ligne')
})

test('un serveur en retard d’une version, qui sert un tableau nu, reste lisible', () => {
  expect(versPage([1, 2])).toMatchObject({ data: [1, 2], total: 2, last_page: 1 })
  expect(versPage([])).toMatchObject({ total: 0, from: null })
  expect(versPage(null)).toBeNull()
})

test('un numéro local reçoit l’indicatif, un numéro étranger garde le sien', () => {
  expect(lienAppel('77 123 45 67')).toBe('tel:+221771234567')
  expect(lienWhatsApp('00221 77 123 45 67', 'Bonjour & merci')).toBe('https://wa.me/221771234567?text=Bonjour%20%26%20merci')
  expect(lienAppel('+33 6 12 34 56 78')).toBe('tel:+33612345678')
})

test('la provenance vient du lien, jamais d’ailleurs', () => {
  expect(lireProvenance('?utm_source=facebook&utm_campaign=jeunes&utm_content=promo14')).toBe('facebook / jeunes / promo14')
  expect(lireProvenance('?fbclid=abc')).toBe('meta')
  expect(lireProvenance('?ville=Saly')).toBeUndefined()
  expect(lireProvenance(`?utm_source=${'x'.repeat(500)}`)).toHaveLength(120)
})

test('une photo sans petite version est servie entière', () => {
  expect(petitesTailles({ url: 'https://x/a.jpg' }, '100vw')).toEqual({})
  expect(petitesTailles({ url: 'https://x/a.jpg', tailles: true }, '100vw').srcSet)
    .toBe('https://x/a.jpg.480.webp 480w, https://x/a.jpg.960.webp 960w')
})

test('l’agenda accepte une adresse avec des virgules, et compte le dernier jour', () => {
  const ics = evenementIcal({ titre: 'Villa; Saly', lieu: 'Route, Saly', debut: '2026-08-12', fin: '2026-08-31' })
  expect(ics).toContain('LOCATION:Route\\, Saly')
  expect(ics).toContain('SUMMARY:Villa\\; Saly')
  expect(ics).toContain('DTEND;VALUE=DATE:20260901')
})

test('le panier s’arrête à ce que le stock permet', () => {
  const garde = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (c: string) => garde.get(c) ?? null, setItem: (c: string, v: string) => garde.set(c, v) })
  ajouterAuPanier(1, 'M', 2, 3)
  ajouterAuPanier(1, 'M', 2, 3)
  ajouterAuPanier(1, 'L', 1, 3)
  expect(JSON.parse(garde.get('panier')!)).toEqual([{ id: 1, taille: 'M', quantite: 3 }, { id: 1, taille: 'L', quantite: 1 }])
})

test('la bonne année se souhaite une fois, et plus après le 15 janvier', () => {
  const garde = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (c: string) => garde.get(c) ?? null, setItem: (c: string, v: string) => garde.set(c, v) })
  vi.useFakeTimers({ now: new Date('2027-01-15T23:59:00Z') })
  expect(voeuAFaire()).toBe(true)
  retenirVoeu()
  expect(voeuAFaire()).toBe(false)
  garde.clear()
  vi.setSystemTime(new Date('2027-01-16T00:00:00Z'))
  expect(voeuAFaire()).toBe(false)
  vi.stubGlobal('localStorage', { getItem: () => { throw new Error('refusé') } })
  vi.setSystemTime(new Date('2027-01-02T12:00:00Z'))
  expect(voeuAFaire()).toBe(false)
})
