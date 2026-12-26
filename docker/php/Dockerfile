# syntax=docker/dockerfile:1

FROM php:8.4-fpm-alpine AS base

# Runtime libraries and build dependencies for the PHP extensions Laravel needs.
RUN apk add --no-cache \
        bash \
        icu-libs \
        libzip \
        oniguruma \
        shadow \
        unzip \
    && apk add --no-cache --virtual .build-deps \
        $PHPIZE_DEPS \
        icu-dev \
        libzip-dev \
        oniguruma-dev \
    && docker-php-ext-install -j"$(nproc)" \
        bcmath \
        intl \
        mbstring \
        opcache \
        pdo_mysql \
    && apk del .build-deps \
    && rm -rf /var/cache/apk/* /tmp/*

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

COPY docker/php/php.ini /usr/local/etc/php/conf.d/zz-app.ini
COPY docker/php/opcache.ini /usr/local/etc/php/conf.d/zz-opcache.ini
COPY docker/php/entrypoint.sh /usr/local/bin/app-entrypoint
RUN chmod +x /usr/local/bin/app-entrypoint

WORKDIR /var/www/html

ENTRYPOINT ["app-entrypoint"]
CMD ["php-fpm"]

# Development image: includes dev dependencies and is used with a bind-mounted source tree.
FROM base AS development

ENV APP_ENV=local

COPY backend/ ./

RUN composer install \
        --no-interaction \
        --prefer-dist \
        --no-progress \
        --optimize-autoloader \
    && mkdir -p \
        storage/app/public \
        storage/framework/cache/data \
        storage/framework/sessions \
        storage/framework/views \
        storage/logs \
        bootstrap/cache \
    && chown -R www-data:www-data storage bootstrap/cache

EXPOSE 9000

# Production image: immutable code, production-only dependencies, and runtime
# caches generated at container start from the injected environment.
FROM base AS production

ENV APP_ENV=production \
    APP_DEBUG=false \
    LOG_CHANNEL=stderr

COPY docker/php/php.production.ini /usr/local/etc/php/conf.d/zz-app.ini
COPY docker/php/opcache.production.ini /usr/local/etc/php/conf.d/zz-opcache.ini
COPY docker/php/entrypoint.production.sh /usr/local/bin/app-entrypoint-production
RUN chmod +x /usr/local/bin/app-entrypoint-production

COPY backend/ ./
COPY docs/openapi.yaml /var/www/docs/openapi.yaml

RUN composer install \
        --no-dev \
        --no-interaction \
        --prefer-dist \
        --no-progress \
        --optimize-autoloader \
        --classmap-authoritative \
    && rm -rf tests phpunit.xml phpunit.mysql.xml phpstan.neon pint.json \
    && mkdir -p \
        storage/app/public \
        storage/framework/cache/data \
        storage/framework/sessions \
        storage/framework/views \
        storage/logs \
        bootstrap/cache \
    && chown -R www-data:www-data storage bootstrap/cache

ENTRYPOINT ["app-entrypoint-production"]
CMD ["php-fpm"]
EXPOSE 9000
