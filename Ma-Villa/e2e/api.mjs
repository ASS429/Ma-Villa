// Une API neuve pour les parcours : base SQLite vide dans un dossier temporaire,
// annonces et comptes de démonstration. Ne touche jamais à la base du poste.
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const cwd = '../backend'
// Une configuration mise en cache ferait ignorer tout ce qui suit, base comprise.
if (existsSync(`${cwd}/bootstrap/cache/config.php`)) throw new Error('Lancez d’abord « php artisan config:clear » dans backend/.')

const base = join(mkdtempSync(join(tmpdir(), 'passetemps-e2e-')), 'essai.sqlite')
writeFileSync(base, '')

const env = {
  ...process.env,
  APP_ENV: 'local',
  APP_DEBUG: 'false',
  APP_KEY: `base64:${randomBytes(32).toString('base64')}`,
  APP_URL: 'http://localhost:8000',
  FRONTEND_URL: 'http://localhost:4173',
  FRONTEND_URLS: 'http://localhost:4173',
  DB_CONNECTION: 'sqlite',
  DB_DATABASE: base,
  CACHE_STORE: 'file',
  QUEUE_CONNECTION: 'sync',
  MAIL_MAILER: 'array',
  TRANSPORT_ACTIF: 'true',
  RESTAURATION_ACTIVE: 'true',
  BOUTIQUE_ACTIVE: 'true',
  BOUTIQUE_DEMO: 'true',
  SEED_PASSWORD: '',
  ADMIN_PASSWORD: '',
  ADMIN_EMAIL: '',
  PHP_CLI_SERVER_WORKERS: '4',
}

spawnSync('php', ['artisan', 'storage:link'], { cwd, env })
const pret = spawnSync('php', ['artisan', 'migrate', '--seed', '--force'], { cwd, env, stdio: 'inherit' })
if (pret.status !== 0) process.exit(1)

// Un avis et une annonce en vedette : des états qu'une base neuve n'a pas.
const avis = "App\\Models\\Avis::create(['user_id' => 1, 'villa_id' => 1, 'note' => 5, 'commentaire' => 'Avis d\u2019essai.']); App\\Models\\Villa::whereKey(1)->update(['vedette' => true]);"
if (spawnSync('php', ['artisan', 'tinker', `--execute=${avis}`], { cwd, env, stdio: 'inherit' }).status !== 0) process.exit(1)

// `--no-reload` : sans lui, Laravel ne transmet pas ces réglages au serveur.
// Sortie ignorée : ses processus survivent un instant à l'arrêt et, reliés à la sortie
// des parcours, les empêchaient de se terminer.
const serveur = spawn('php', ['artisan', 'serve', '--port=8000', '--no-reload'], { cwd, env, stdio: 'ignore' })
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => serveur.kill(signal))
serveur.on('exit', (code) => process.exit(code ?? 0))
