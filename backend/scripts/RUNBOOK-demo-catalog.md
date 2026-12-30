# Runbook — replace the placeholder catalog on the VPS demo

The live demo (tienda.alejandro-martinezleiva.dev) shows twelve placeholder
products ("Multicolor Camiseta", brand "Not Applicable", 25 SEK each) left by
`seed_dataset.py`. `seed_real.py` replaces the whole catalog with real items
from the fashion-second-hand dataset: real images, three-language names and
fixed categories (see `normalize_type`).

Run this from the VPS, inside the backend container, after taking a backup.

## 1. Backup

```bash
cd /opt/tiendavirtual            # wherever docker-compose.vps.yml lives
docker compose -f docker-compose.vps.yml exec -T db sh -c \
  'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > /root/tienda-$(date +%F).sql.gz
ls -la /root/tienda-*.sql.gz      # keep it until step 4 passes
```

## 2. Re-seed

```bash
docker compose -f docker-compose.vps.yml exec backend \
  uv run python scripts/seed_real.py --limit 120
```

The script TRUNCATEs carts, orders, wishlists, reviews, variants, products and
categories, then recreates the catalog. It downloads one dataset shard on the
first run and stores product images under `UPLOAD_DIR/products`.

## 3. Restart the API so caches pick up the new catalog

```bash
docker compose -f docker-compose.vps.yml restart backend worker
```

## 4. Verify

```bash
curl -s https://tienda.alejandro-martinezleiva.dev/api/v1/categories | jq -r '.[].name'
#   expect Chaqueta (not Jacker) and Camisón (not Nightgown)
curl -s 'https://tienda.alejandro-martinezleiva.dev/api/v1/products?page=1&page_size=100' \
  | jq -r '.[] | "\(.brand) — \(.name)"' | sort | uniq -c | sort -rn | head
#   expect no "Not Applicable" brand and varied names and prices
```

Then run the Playwright suite against the live site from a checkout:

```bash
cd frontend && PLAYWRIGHT_BASE_URL=https://tienda.alejandro-martinezleiva.dev pnpm exec playwright test
```

## Rollback

```bash
docker compose -f docker-compose.vps.yml exec -T db sh -c \
  'gunzip -c /root/tienda-<date>.sql.gz | psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```
