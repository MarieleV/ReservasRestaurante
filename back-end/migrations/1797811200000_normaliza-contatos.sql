-- Up Migration

-- Se duas contas diferirem só por maiúsculas no e-mail, a migration falha sem alterar nada.
UPDATE usuarios SET email = lower(trim(email)), telefone = regexp_replace(telefone, '\D', '', 'g');

ALTER TABLE usuarios ADD CONSTRAINT usuarios_email_minusculo CHECK (email = lower(email));

-- Down Migration

-- Os textos originais não são recuperados; os dados continuam válidos no esquema anterior.
ALTER TABLE usuarios DROP CONSTRAINT usuarios_email_minusculo;
