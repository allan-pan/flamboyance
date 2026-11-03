# flamboyance
Flamingo

# quickstart
## local
   ```bash
   cp .env.example .env    # set variables
   docker compose up --build
   ```

## selfhost
   ```bash
   cp .env.example .env.prod    # set variables
   docker compose --env-file .env.prod -f compose.yaml -f compose.prod.yaml up -d --build
   docker compose --env-file .env.prod -f compose.yaml -f compose.prod.yaml exec api python -m routers.bankofcanada_sync --start yyyy-mm-dd --end yyyy-mm-dd     # backfill fx rates
   ```
