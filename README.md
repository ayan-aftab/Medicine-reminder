# Dawai Sathi (English + Urdu)

Medicine reminders, stock manager, family care and reports. Installable PWA with a Supabase cloud backend.

## Folder structure
- `index.html`, `css/styles.css`, `js/` (config, i18n, store, app), `sw.js`, `manifest.webmanifest`, `assets/`
- `supabase/schema.sql` (database + security rules)
- `supabase/functions/send-reminders/` (background push reminders + optional caregiver emails)

## 1. Run it locally (works immediately, local-only mode)
    npx serve .        (or: python3 -m http.server 8000)
Open the shown address. Without Supabase set up, data is saved in this browser only.

## 2. Turn on the cloud backend (data survives refresh, sync across devices)
1. Create a free project at https://supabase.com.
2. Authentication > Providers: enable **Anonymous sign-ins**.
3. SQL Editor: paste and run `supabase/schema.sql`.
4. Project Settings > API: copy the Project URL and anon public key into `js/config.js`.

The name popup creates an anonymous account on first launch. Every table has row-level security, so each user can only read their own data.
Note: an anonymous account lives in the browser session. If someone clears all site data, they lose access to that account. Adding email login is the recommended next step for long-term recovery.

## 3. Background notifications (works even when the app is closed)
1. Generate keys: `npx web-push generate-vapid-keys`. Put the public key in `js/config.js`.
2. Install the Supabase CLI, then:
       supabase functions deploy send-reminders --no-verify-jwt
       supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:you@example.com
3. Schedule it every minute (SQL Editor, enable `pg_cron` and `pg_net` first):
       select cron.schedule('dawai-reminders','* * * * *',$$
         select net.http_post(url:='https://YOUR-REF.functions.supabase.co/send-reminders',
         headers:=jsonb_build_object('Authorization','Bearer YOUR_ANON_KEY')) $$);
4. Host the app over **HTTPS** (Netlify, Vercel, GitHub Pages, Cloudflare Pages). Push does not work on plain http (except localhost).
5. In the app: Settings > Enable notifications. On iPhone, first install the app with Share > Add to Home Screen (iOS 16.4+).

Optional caregiver emails: create a Resend account and run `supabase secrets set RESEND_API_KEY=... MAIL_FROM="Dawai Sathi <you@yourdomain.com>"`.

## 4. Install as an app
The app shows an install popup after the name step. Android/desktop Chrome and Edge use the install button; iOS uses Share > Add to Home Screen.

## Medical safety
The app never recommends medicines or doses. Instructions are whatever the user copies from their doctor or prescription. Missed doses show a warning not to double up.
