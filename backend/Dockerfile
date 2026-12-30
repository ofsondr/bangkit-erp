FROM composer:2 AS composer
FROM node:22-bookworm-slim AS pdf-runtime
WORKDIR /app
COPY package.json package-lock.json ./
RUN PUPPETEER_SKIP_DOWNLOAD=true npm ci --omit=dev

FROM php:8.4-cli-bookworm
RUN apt-get update \
    && apt-get install -y --no-install-recommends chromium-headless-shell fonts-liberation unzip \
    && docker-php-ext-install bcmath pdo_mysql \
    && rm -rf /var/lib/apt/lists/*
RUN echo "upload_max_filesize=10M" > /usr/local/etc/php/conf.d/uploads.ini \
    && echo "post_max_size=12M" >> /usr/local/etc/php/conf.d/uploads.ini
COPY --from=composer /usr/bin/composer /usr/local/bin/composer
WORKDIR /app
COPY --from=pdf-runtime /usr/local/bin/node /usr/local/bin/node
COPY --from=pdf-runtime /app/node_modules ./node_modules
ENV LARAVEL_PDF_NODE_BINARY=/usr/local/bin/node \
    LARAVEL_PDF_NODE_MODULES_PATH=/app/node_modules \
    LARAVEL_PDF_CHROME_PATH=/usr/bin/chromium-headless-shell \
    LARAVEL_PDF_TEMP_PATH=/app/storage/framework/cache \
    LARAVEL_PDF_NO_SANDBOX=true
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-interaction --prefer-dist --no-scripts --no-autoloader
COPY . .
RUN composer dump-autoload --no-dev --optimize --no-interaction \
    && install -d -m 700 -o www-data -g www-data /var/www/.config /var/www/.cache \
    && chown -R www-data:www-data storage bootstrap/cache
ENV XDG_CACHE_HOME=/tmp/chromium-cache \
    XDG_CONFIG_HOME=/tmp/chromium-config
USER www-data
RUN mkdir -p -m 700 /tmp/chromium-cache /tmp/chromium-config \
    && php -r 'require "vendor/autoload.php"; $app = require "bootstrap/app.php"; $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); $pdf = base64_decode(Spatie\LaravelPdf\Facades\Pdf::html("<p>Invoice PDF check</p>")->withBrowsershot(static fn (Spatie\Browsershot\Browsershot $browser) => App\Services\DocumentPdf::configureBrowsershot($browser))->base64(), true); exit(is_string($pdf) && str_starts_with($pdf, "%PDF-") ? 0 : 1);' \
    && rm -rf /tmp/chromium-cache /tmp/chromium-config \
    && mkdir -p -m 700 /tmp/chromium-cache /tmp/chromium-config
EXPOSE 8000
CMD ["php", "artisan", "serve", "--host=0.0.0.0", "--port=8000"]
