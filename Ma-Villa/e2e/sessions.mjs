// Une connexion par rôle, gardée pour tous les parcours : la connexion est limitée
// à quelques essais par minute.
import { mkdirSync, writeFileSync } from 'node:fs'

const COMPTES = { client: 'sophie.martin@gmail.com', proprietaire: 'amadou.diallo@mavilla.sn', admin: 'admin@mavilla.sn' }

export default async () => {
  mkdirSync('e2e/.sessions', { recursive: true })
  for (const [role, identifiant] of Object.entries(COMPTES)) {
    const r = await fetch('http://localhost:8000/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ identifiant, password: 'password' }),
    })
    if (!r.ok) throw new Error(`Connexion ${role} : ${r.status} ${await r.text()}`)
    const { token, user } = await r.json()
    writeFileSync(`e2e/.sessions/${role}.json`, JSON.stringify({
      cookies: [],
      origins: [{ origin: 'http://localhost:4173', localStorage: [
        { name: 'token', value: token },
        { name: 'user', value: JSON.stringify(user) },
      ] }],
    }))
  }
}
