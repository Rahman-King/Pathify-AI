
DO $$
DECLARE
  uid_user uuid;
  uid_resp uuid;
  uid_admin uuid;
BEGIN
  -- USER
  SELECT id INTO uid_user FROM auth.users WHERE email = 'user@pathify.test';
  IF uid_user IS NULL THEN
    uid_user := gen_random_uuid();
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token
    ) VALUES (
      '00000000-0000-0000-0000-000000000000', uid_user, 'authenticated', 'authenticated',
      'user@pathify.test', crypt('user123', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      '{"username":"user"}'::jsonb,
      now(), now(), '', '', '', ''
    );
    INSERT INTO auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
    VALUES (gen_random_uuid(), uid_user, jsonb_build_object('sub', uid_user::text, 'email', 'user@pathify.test'), 'email', uid_user::text, now(), now(), now());
  END IF;

  -- RESPONDER
  SELECT id INTO uid_resp FROM auth.users WHERE email = 'responder@pathify.test';
  IF uid_resp IS NULL THEN
    uid_resp := gen_random_uuid();
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token
    ) VALUES (
      '00000000-0000-0000-0000-000000000000', uid_resp, 'authenticated', 'authenticated',
      'responder@pathify.test', crypt('responder123', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      '{"username":"responder"}'::jsonb,
      now(), now(), '', '', '', ''
    );
    INSERT INTO auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
    VALUES (gen_random_uuid(), uid_resp, jsonb_build_object('sub', uid_resp::text, 'email', 'responder@pathify.test'), 'email', uid_resp::text, now(), now(), now());
  END IF;
  INSERT INTO public.user_roles (user_id, role) VALUES (uid_resp, 'responder')
    ON CONFLICT (user_id, role) DO NOTHING;

  -- ADMIN
  SELECT id INTO uid_admin FROM auth.users WHERE email = 'admin@pathify.test';
  IF uid_admin IS NULL THEN
    uid_admin := gen_random_uuid();
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token
    ) VALUES (
      '00000000-0000-0000-0000-000000000000', uid_admin, 'authenticated', 'authenticated',
      'admin@pathify.test', crypt('admin123', gen_salt('bf')),
      now(), '{"provider":"email","providers":["email"]}'::jsonb,
      '{"username":"admin"}'::jsonb,
      now(), now(), '', '', '', ''
    );
    INSERT INTO auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
    VALUES (gen_random_uuid(), uid_admin, jsonb_build_object('sub', uid_admin::text, 'email', 'admin@pathify.test'), 'email', uid_admin::text, now(), now(), now());
  END IF;
  INSERT INTO public.user_roles (user_id, role) VALUES (uid_admin, 'admin')
    ON CONFLICT (user_id, role) DO NOTHING;
END $$;
