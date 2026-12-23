create unique index if not exists gift_orders_creator_stage_uidx on gift_orders (creator_id, stage);

update email_log
set
  body_html = regexp_replace(
    regexp_replace(body_html, 'https?://[^[:space:]<>"]+/hub/enter\?token=[^[:space:]<>"]+', '[sign-in link sent securely, redacted from log]', 'gi'),
    '/hub/enter\?token=[^[:space:]<>"]+',
    '[sign-in link sent securely, redacted from log]',
    'gi'
  ),
  body_text = regexp_replace(
    regexp_replace(body_text, 'https?://[^[:space:]<>"]+/hub/enter\?token=[^[:space:]<>"]+', '[sign-in link sent securely, redacted from log]', 'gi'),
    '/hub/enter\?token=[^[:space:]<>"]+',
    '[sign-in link sent securely, redacted from log]',
    'gi'
  )
where body_html like '%/hub/enter?token=%'
   or body_text like '%/hub/enter?token=%'
   or body_html like '%token=%'
   or body_text like '%token=%';
