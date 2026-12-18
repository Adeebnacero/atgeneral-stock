# ATGeneral stock system

Stock, landed cost and pricing for ATGeneral. Direction A design, one database for the admin app now and the website later.

## Layout

```
apps/admin/       Next.js admin app (Direction A)
packages/core/    landed cost, average cost, markup and rounding, with tests
packages/db/      database types
packages/ui/      design tokens: dark, light and match-device themes
supabase/         migrations and database tests
scripts/          db-test.sh runs migrations + tests on a throwaway Postgres
.github/          CI on every push, nightly encrypted backup
```

## Run locally

```bash
pnpm install
cp apps/admin/.env.example apps/admin/.env.local   # fill in the publishable key
pnpm dev                                           # http://localhost:3000
pnpm test                                          # costing rules
PGHOST=localhost PGUSER=postgres scripts/db-test.sh  # database tests
```

## Database changes

Every change is a new file in `supabase/migrations/`. Test it with `scripts/db-test.sh`, then apply it to the live project
(`supabase db push`, or through the Supabase dashboard's SQL editor). Never edit live tables by hand.

## Accounts and secrets

| Where | Name | What |
| --- | --- | --- |
| Vercel env | `NEXT_PUBLIC_SUPABASE_URL` | `https://defatneimyzfynrivtxf.supabase.co` |
| Vercel env | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → Project settings → API keys (publishable) |
| GitHub secret | `SUPABASE_DB_URL` | Supabase → Connect → Session pooler connection string, with the database password |
| GitHub secret | `BACKUP_PASSPHRASE` | Any long passphrase. Keep a copy in your password manager: you need it to restore |

The service role key is never used by this app.

## Restore a backup

1. GitHub → Actions → Nightly database backup → pick a run → download the artifact.
2. `gpg --decrypt atgeneral-stock-<date>.dump.gpg > backup.dump`
3. `pg_restore --clean --if-exists --no-owner -d "$SUPABASE_DB_URL" backup.dump`

## Sign-in

There is no sign-up page. Add your account in Supabase → Authentication → Users → Add user. The first account becomes the owner.
In Authentication → Sign In / Providers, turn off "Allow new users to sign up".
