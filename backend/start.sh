#!/bin/sh
set -e

cd /var/www

echo "==> Nettoyage du cache de configuration..."
php artisan config:clear
# Vide aussi les compteurs de débit, sans gravité. Les verrous des tâches
# planifiées, eux, survivent à un arrêt brutal et bloqueraient la tâche un jour.
php artisan cache:clear
php artisan schedule:clear-cache || true

echo "==> Migrations..."
php artisan migrate --force

echo "==> Lien de stockage..."
php artisan storage:link 2>/dev/null || true

echo "==> Peuplement initial (ignoré si des villas existent déjà)..."
php artisan db:seed --force

# Les notifications (nouvelle réservation, confirmation, réinitialisation de mot
# de passe) implémentent ShouldQueue. Sans ce worker, elles s'empilent dans la
# table `jobs` et ne partent jamais — sans la moindre erreur visible.
#
# La boucle relance le worker s'il s'arrête ; --max-time le recycle chaque heure
# pour éviter toute dérive mémoire sur un processus de longue durée. Quatre essais
# sur douze minutes : une panne courte du service d'envoi ne perd aucun message.
echo "==> Démarrage du worker de file d'attente..."
while true; do
    php artisan queue:work --tries=4 --backoff=30,120,600 --memory=256 --sleep=3 --max-time=3600 --quiet || true
    echo "[queue] worker arrêté, redémarrage dans 5s"
    sleep 5
done &

# L'ordonnanceur. Une seule tache pour l'instant : trancher le sort des
# reversements restes en cours quand le rappel de PayDunya n'arrive jamais.
# Sans lui, un versement resterait en suspens indefiniment et son montant
# disparaitrait des deux consoles -- c'est ainsi que de l'argent se perd de vue.
#
# `schedule:work` plutot qu'une entree cron : l'hebergeur ne fournit pas de
# cron, et cette boucle vit avec le conteneur.
echo "==> Demarrage de l'ordonnanceur..."
while true; do
    php artisan schedule:work --quiet || true
    echo "[schedule] ordonnanceur arrete, redemarrage dans 5s"
    sleep 5
done &

echo "==> Diagnostic d'infrastructure..."
php artisan passetemps:diagnostic || true

# Plusieurs processus : avec un seul, une requête lente (vérification
# PayDunya, notification poussée) faisait attendre tous les visiteurs.
# Laravel ignore PHP_CLI_SERVER_WORKERS sans `--no-reload` — l'option ne
# sert qu'à relancer le serveur quand .env change, et il n'y en a pas ici.
export PHP_CLI_SERVER_WORKERS="${PHP_CLI_SERVER_WORKERS:-4}"
echo "==> Démarrage du serveur sur le port ${PORT:-10000} (${PHP_CLI_SERVER_WORKERS} processus)..."
exec php artisan serve --no-reload --host=0.0.0.0 --port=${PORT:-10000}
