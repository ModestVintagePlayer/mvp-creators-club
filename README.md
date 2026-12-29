# MVP Creators Club

Stage 1 web application for Modest Vintage Player.

- `/` Welcome and application
- `/hub` Creator Hub
- `/admin` MVP admin dashboard

The app runs on the seeded MVP catalog until Shopify Admin API credentials are added. Creator Hub sign-in links are emailed only when Resend or SMTP credentials are added. Until then, approved creators should contact josh@themvp.co.nz, and an admin can preview an approved creator Hub from the Admin dashboard.

When an admin approves a creator, the app issues a unique 10% follower code and the branded link `https://www.modestvintageplayer.com/discount/<CODE>`. If Shopify credentials are present, the code is created in Shopify. If they are not, the code is stored locally with a pending or mock status.

Attributed Shopify orders earn 15% commission on the net product subtotal, excluding shipping and tax. Commissions stay pending for 30 days, then become eligible for the monthly payout. Creators save a PayPal or Wise email in the Hub. Admins use the Payouts tab to sync orders, export the monthly CSV, and mark payouts paid.

Set `ADMIN_ACCESS_KEY` for maintenance scripts that call the admin key login endpoint. The app never generates or returns an admin key. Local data and uploads live under `DATA_DIR` (`./data` by default). Render hosting notes are in `DEPLOY_RENDER.md`.

Creator Hub sign-in links stay usable for 2 days and can be opened more than once during that time. Each approved creator link opens only that creator's `/hub`. Only `josh@themvp.co.nz` and `info@themvp.co.nz` can receive an Admin sign-in link, and only those exact addresses open `/admin` as admin. Other `@themvp.co.nz` addresses, plus-aliases such as `josh+test@`, and any `ADMIN_EMAILS` override do not get admin access. Those admin links also stay usable for 2 days and can be opened more than once. The admin access key login remains available for maintenance scripts and is not shown on the `/admin` screen. Admin emails are never treated as creator accounts. A creator session cannot read admin data or run admin actions.

Gift orders use the approved creator country and, for Stage 1, the approved piece and option. The server checks those values against the live catalog before a gift can wait for admin approval.

Creator gift submissions stay in Pending Admin Approval until an MVP admin clicks Approve & Create Shopify Order. Nothing is written to Shopify or marked ready to fulfil before that.

New applications, creator content uploads, and pending gift orders notify `ADMIN_NOTIFICATION_EMAIL`, defaulting to `josh@themvp.co.nz`. Those alerts send through Resend or SMTP when configured, and every send is stored in the Admin Email Log with sign-in tokens redacted.

Approved creators receive MVP Creators Club perks. A one-off US$200 bonus is earned only when a piece of content scales past US$1,000 in paid ad spend, and Admin can mark that asset as Scaled Paid Ad ($200 Bonus Earned).
