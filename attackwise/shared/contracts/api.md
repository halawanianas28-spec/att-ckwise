# ATT&CKWISE API contract (v1)

Base path: `/api/v1`. The API is read-only: every endpoint accepts `GET` (and `HEAD`) and takes no request body. Routes are defined in `backend/routes/api.php`.

| Endpoint | Success response | Wrapped in `data`? |
|---|---|---|
| `GET /health` | `{"data": {"status": "ok"}}` | Yes |
| `GET /attack/index` | MITRE's collection index | Yes |
| `GET /attack/bundles/{domain}/{version}` | Raw STIX bundle | **No** |
| `GET /d3fend/version` | Upstream and synced D3FEND versions | Yes |
| `GET /d3fend/mapping` | Prepared ATT&CK ↔ D3FEND mapping | **No** |
| `GET /d3fend/attack/{attackId}` | D3FEND defenses for one technique | Yes |

## Parameter validation

| Parameter | Accepted format | Further check |
|---|---|---|
| `domain` | `[a-z0-9-]+`, e.g. `enterprise-attack` | Must match a collection name in MITRE's index, otherwise `404 domain_not_found` |
| `version` | Numbers separated by dots, e.g. `20.1` | Must be listed for that domain in MITRE's index, otherwise `404 version_not_found` |
| `attackId` | `T1234` or `T1234.001` | Must be known to D3FEND, otherwise `404 technique_not_found` |

A value that does not match the accepted format does not match the route, so it returns `404 not_found`. Bundles are downloaded only from URLs listed in MITRE's index; the API accepts no URLs from the client.

## Rate limiting

120 requests per minute per client IP address, shared by all `/api/v1` endpoints. Responses carry `X-RateLimit-Limit` and `X-RateLimit-Remaining`. Above the limit the API returns `429 rate_limited` with a `Retry-After` header.

## Errors

```json
{"error": {"code": "version_not_found", "message": "ATT&CK version [99] is not available for domain [enterprise-attack]."}}
```

| Status | `code` | Meaning |
|---|---|---|
| 404 | `not_found` | Unknown endpoint, or a parameter in the wrong format |
| 404 | `domain_not_found`, `version_not_found`, `technique_not_found` | Valid format, but no such item |
| 405 | `method_not_allowed` | Method other than `GET`/`HEAD` |
| 429 | `rate_limited` | Too many requests |
| 502 | `upstream_unavailable` | MITRE could not be reached and no stored copy can be used |
| 503 | `d3fend_not_synced` | `d3fend:sync` has not completed yet |
| other | `http_error` | Any other HTTP error |

An unexpected server error (500) uses Laravel's default JSON body, `{"message": ...}`, not the format above.

## Endpoints

### `GET /api/v1/health`

Returns `{"data": {"status": "ok"}}`. It shows that the API responds; it does not check MITRE, the disk cache or the database. Laravel's own health page is at `/up`, outside `/api`.

### `GET /api/v1/attack/index`

Returns `{"data": <index>}`, where `<index>` is MITRE's ATT&CK collection index, unchanged. It is stored on disk and refreshed after `ATTACK_INDEX_TTL` seconds (default 3600). If MITRE is unreachable, the stored copy is served.

### `GET /api/v1/attack/bundles/{domain}/{version}`

Returns the STIX bundle exactly as published by MITRE, with no `data` wrapper:

```json
{"type": "bundle", "id": "bundle--...", "objects": [ ... ]}
```

The server does not parse or filter it. Revoked and deprecated objects are included; the frontend extracts tactics, techniques and mitigations and hides the revoked and deprecated ones. Each version is downloaded once and then served from disk. `Cache-Control: public, max-age=86400`.

### `GET /api/v1/d3fend/version`

```json
{"data": {
  "upstream": { "version": "1.6.0", "release_date": "...", "...": "..." },
  "synced": { "d3fend_version": "1.6.0", "generated_at": "...", "attack_ids_covered": 441, "unique_relationships": 7039 }
}}
```

`upstream` is D3FEND's `version.json`, refreshed after `D3FEND_VERSION_TTL` seconds (default 3600). `synced` describes the stored mapping and is `null` before the first sync.

### `GET /api/v1/d3fend/mapping`

Returns the mapping prepared by `d3fend:sync` in the `attackwise-d3fend-v1` format, with no `data` wrapper:

```json
{
  "format": "attackwise-d3fend-v1",
  "source": { "api": "...", "note": "...", "attackVersion": null, "d3fendVersion": "...", "d3fendReleaseDate": "...", "generatedAt": "..." },
  "defenses": { "<ontology ID>": { "d3fendId": "...", "name": "...", "tactic": "...", "query": "...", "description": "..." } },
  "attacks": { "T1566": { "name": "...", "tactics": ["..."] } },
  "mappings": { "T1566": [ { "d": "<ontology ID>", "t": "D3FEND inferred mapping", "e": [ ["<defense relation>", "<offensive relation>", "<artifact>", ["<ATT&CK tactic>"]] ] } ] }
}
```

`query` is the defense's parent technique in the D3FEND ontology. Returns `503 d3fend_not_synced` until the first sync. `Cache-Control: public, max-age=3600`.

If this request fails, the frontend loads its bundled copy, `/d3fend/attack-d3fend.json` (source: `frontend/public/d3fend/attack-d3fend.json`). That is a static file of the frontend, not an API endpoint.

### `GET /api/v1/d3fend/attack/{attackId}`

```json
{"data": {
  "attack_id": "T1566", "name": "Phishing", "tactics": ["Initial Access"],
  "relations": [ {
    "defense": { "id": "d3f:...", "ontology_id": "...", "d3fend_id": "...", "name": "...", "tactic": "...", "query": "..." },
    "type": "D3FEND inferred mapping",
    "evidence": [ { "defense_relation": "...", "offensive_relation": "...", "artifact": "...", "attack_tactics": ["..."] } ]
  } ]
}}
```

Read from D3FEND on request and stored for `D3FEND_TECHNIQUE_TTL` seconds (default 86400). The stored copy is served if D3FEND is unreachable. The frontend does not currently use this endpoint.

## D3FEND synchronization

`php artisan d3fend:sync` builds the mapping from `https://d3fend.mitre.org` (`/api/version.json`, `/api/offensive-technique/all.json`, `/api/offensive-technique/attack/{ID}.json`, `/ontologies/d3fend.json`). It is scheduled daily at 03:00 and skipped when the D3FEND version is unchanged; `--force` rebuilds. A failed sync keeps the previous mapping.

## CORS

Only origins listed in `CORS_ALLOWED_ORIGINS` may call `/api/*` from another origin. The built frontend is served by Laravel from the same origin, and `npm run dev` proxies `/api` to `127.0.0.1:8000`, so neither needs CORS.

## Frontend delivery

Laravel serves the built frontend from `frontend/.output/public` for every path except `/api/*` and `/up`. Extensionless paths return `index.html`, missing files return 404, and dotfiles are never served. Files under `_nuxt/` are cached as immutable; others are revalidated. If the build is missing, the response is a plain-text 503. `FRONTEND_DIST_PATH` overrides the location and must be an absolute path.

The Postman collection is `postman/ATTACKWISE.postman_collection.json`.
