update contracts
set body_html = replace(body_html, 'MVP Club', 'MVP Creators Club')
where body_html like '%MVP Club%';

update email_log
set body_html = replace(body_html, 'MVP Club', 'MVP Creators Club'),
    body_text = replace(body_text, 'MVP Club', 'MVP Creators Club'),
    subject = replace(subject, 'MVP Club', 'MVP Creators Club')
where body_html like '%MVP Club%'
   or body_text like '%MVP Club%'
   or subject like '%MVP Club%';
