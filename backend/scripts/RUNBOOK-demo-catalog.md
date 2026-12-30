# Runbook — replace the placeholder catalog on the VPS demo

The live demo (tienda.alejandro-martinezleiva.dev) shows twelve placeholder
products ("Multicolor Camiseta", brand "Not Applicable", 25 SEK each) left by
`seed_dataset.py`. `seed_real.py` replaces the whole catalog with real items
from the fashion-second-hand dataset: real images, three-language names and
fixed categories (see `normalize_type`).

Run this from the VPS, inside the backend container, after taking a backup.

## 1. Backup

```bash
cd /opt/la-tiendita
DC="docker compose -p la-tiendita -f docker-compose.yml -f docker-compose.prod.yml -f docker-compose.vps.yml"
$DC exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB"' | gzip > /root/tiendita-$(date +%F).sql.gz
ls -la /root/tiendita-*.sql.gz      # keep it until step 4 passes
```

## 2. Re-seed

The runtime image does not ship `scripts/` nor the `seed` extra (`pyarrow`), so
mount the scripts and install pyarrow in a throwaway container:

```bash
$DC run --rm -v /opt/la-tiendita/backend/scripts:/tmp/scripts backend sh -c \
  "pip install -q --no-cache-dir 'pyarrow>=16.0' && PYTHONPATH=/app python /tmp/scripts/seed_real.py --limit 120"
```

The script TRUNCATEs carts, orders, wishlists, reviews, variants, products and
categories, then recreates the catalog. It downloads one dataset shard on the
first run and stores product images under `UPLOAD_DIR/products`.

## 3. Restart the API so caches pick up the new catalog

```bash
$DC restart backend worker
```

## 4. Verify

```bash
curl -s https://tienda.alejandro-martinezleiva.dev/api/v1/categories \
  | python3 -c "import json,sys; print([c['name'] for c in json.load(sys.stdin)])"
#   expect Chaqueta (not Jacker) and Camisón (not Nightgown)
curl -s 'https://tienda.alejandro-martinezleiva.dev/api/v1/products?page=1&page_size=100' \
  | python3 -c "import json,sys; d=json.load(sys.stdin); it=d if isinstance(d,list) else d.get('items',[]); print(len(it)); [print(p['brand'],'—',p['name']) for p in it[:10]]"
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
