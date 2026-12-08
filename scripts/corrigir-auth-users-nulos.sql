-- Corrige "Database error finding users" (lista de usuários do Auth).
-- Causa: usuários inseridos direto por SQL ficam com colunas de token NULL,
-- e o Auth do Supabase espera texto vazio. Não altera senha, e-mail nem perfil.
-- Rodar 1x no SQL Editor do Supabase.

UPDATE auth.users SET
  confirmation_token         = COALESCE(confirmation_token, ''),
  recovery_token             = COALESCE(recovery_token, ''),
  email_change_token_new     = COALESCE(email_change_token_new, ''),
  email_change_token_current = COALESCE(email_change_token_current, ''),
  email_change               = COALESCE(email_change, ''),
  phone_change               = COALESCE(phone_change, ''),
  phone_change_token         = COALESCE(phone_change_token, ''),
  reauthentication_token     = COALESCE(reauthentication_token, '')
WHERE confirmation_token IS NULL OR recovery_token IS NULL
   OR email_change_token_new IS NULL OR email_change_token_current IS NULL
   OR email_change IS NULL OR phone_change IS NULL
   OR phone_change_token IS NULL OR reauthentication_token IS NULL;
