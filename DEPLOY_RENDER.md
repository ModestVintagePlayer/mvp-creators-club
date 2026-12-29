# Deploy MVP Creators Club on Render

Host the app at `https://creators.modestvintageplayer.com`.

## Service

1. Create a Render Web Service from this repository, or apply `render.yaml`.
2. Use Node, build with `npm ci && npm run build`, and start with `npm start`.
3. Attach a persistent disk mounted at `/var/data`.
4. Point the custom domain `creators.modestvintageplayer.com` at the Render service.
5. Health check path: `/api/health`.

The persistent disk keeps the local database and creator uploads across redeploys. If you also attach Render Postgres, set `DATABASE_URL` and the app will use Postgres while uploads still stay on the disk.

## Environment variables

| Name | Purpose |
| --- | --- |
| `ADMIN_ACCESS_KEY` | Admin key for maintenance scripts that call `/api/admin/login`. Required in production. The app never generates or returns a key, and the `/admin` screen does not show a key field. |
| Admin sign-in | Fixed to `josh@themvp.co.nz` and `info@themvp.co.nz` only. `ADMIN_EMAILS` is ignored. Other addresses, including plus-aliases, cannot open `/admin` as admin. |
| `PUBLIC_BASE_URL` | Public origin used in emailed links. Set to `https://creators.modestvintageplayer.com`. |
| `DATA_DIR` | Persistent data root. Use `/var/data` on Render. Defaults to `./data` in local development. |
| `SHOPIFY_STORE_DOMAIN` | Store domain, for example `modest-vintage-player.myshopify.com`. |
| `SHOPIFY_ADMIN_ACCESS_TOKEN` | Optional Admin API token. If set, the app uses it directly. Otherwise it requests a token with the Dev Dashboard client credentials grant. |
| `SHOPIFY_CLIENT_ID` | Dev Dashboard app Client ID. Used with `SHOPIFY_CLIENT_SECRET` when `SHOPIFY_ADMIN_ACCESS_TOKEN` is unset. |
| `SHOPIFY_CLIENT_SECRET` | Dev Dashboard app Client secret. The app exchanges it for a short-lived Admin API token and refreshes that token automatically. |
| `SHOPIFY_WEBHOOK_SECRET` | Secret used to verify Shopify webhook HMAC signatures. Required in production. |
| `RESEND_API_KEY` | Resend API key for creator and admin email. |
| `EMAIL_FROM` | From address for outbound email. |

Optional: `DATABASE_URL` for Render Postgres, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, and `SMTP_PASS` if you send mail over SMTP instead of Resend.

## Shopify webhooks

After the service is live, add HTTPS webhooks to:

`https://creators.modestvintageplayer.com/api/shopify/webhooks`

Topics:

- `orders/create`
- `orders/updated`
- `orders/cancelled`
- `refunds/create`

Use the same secret stored in `SHOPIFY_WEBHOOK_SECRET`. Admin can also click **Sync Shopify Orders** if a webhook is missed.

Gift orders still wait for MVP Admin approval before anything is created in Shopify.
