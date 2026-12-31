# Le serveur web et PHP dans un seul programme (FrankenPHP, bâti sur Caddy), à la
# place du serveur de développement de PHP, qui servait la production jusqu'au
# 31 décembre 2026 : quatre requêtes lentes et tout le monde attendait.
#
# Version épinglée, pas « php8.4 » : PHP2Shell (CVE-2026-109618 et CVE-2026-109619,
# exécution de code à distance) est corrigé en 8.4.27. Une étiquette mouvante peut
# ressortir d'un cache de construction. À monter à chaque correctif de sécurité.
FROM dunglas/frankenphp:1.14.3-php8.4.29-trixie

# gd lit JPEG et WebP : sans eux, les photos de téléphone partaient en ligne sans
# être réduites. gmp sert à `php artisan push:cles`, pas à l'envoi.
RUN install-php-extensions pdo_pgsql exif pcntl bcmath gd gmp opcache

# pg_dump, pour la copie quotidienne de la base. Il refuse un serveur plus récent que
# lui : la base est en 18 et Debian 13 n'offre que le 17, d'où le dépôt de PostgreSQL.
# À monter avec la base.
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates unzip \
    && curl -fsSL -o /usr/share/keyrings/pgdg.asc https://www.postgresql.org/media/keys/ACCC4CF8.asc \
    && . /etc/os-release \
    && echo "deb [signed-by=/usr/share/keyrings/pgdg.asc] https://apt.postgresql.org/pub/repos/apt ${VERSION_CODENAME}-pgdg main" \
        > /etc/apt/sources.list.d/pgdg.list \
    && apt-get update && apt-get install -y --no-install-recommends postgresql-client-18 \
    && apt-get clean && rm -rf /var/lib/apt/lists/*

RUN cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini"
COPY php.ini "$PHP_INI_DIR/conf.d/zz-passetemps.ini"
COPY Caddyfile /etc/caddy/Caddyfile

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /var/www
COPY . .

# Le serveur n'écrit que dans ces dossiers, et ne tourne pas en root. Le programme
# perd son droit d'ouvrir les ports 80 et 443 : inutile ici, et un hébergeur qui
# refuse ce droit refuserait de le lancer.
RUN COMPOSER_ALLOW_SUPERUSER=1 composer install --no-dev --optimize-autoloader --no-interaction \
    && ln -s /var/www/storage/app/public public/storage \
    && setcap -r /usr/local/bin/frankenphp \
    && useradd --system --no-create-home app \
    && chown -R app storage bootstrap/cache /config/caddy /data/caddy \
    && install -m 755 start.sh /start.sh

USER app

EXPOSE 10000

CMD ["/start.sh"]
