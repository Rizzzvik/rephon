# REPHON 24X7

REPHON 24X7 is a door-to-door phone repair service. Customers submit a repair request online; the team collects the phone, repairs it at its workshop, and returns it to the customer.

## Customer pages

- `/` — repair introduction and the collection, workshop repair, and return process.
- `/repair` — device and issue selection, workbook price check, pickup details, and request submission.

Legacy Buy, Sell, Catalogue, Doorstep, Nearest Service, and Track Request URLs redirect to `/repair`. Their customer APIs and the WhatsApp Cloud API/webhook/inbox are removed. The WhatsApp contact is a plain `wa.me` link only; the website does not call a WhatsApp API.

## Run locally

Requirements: Node.js 22 or later, npm, and a Supabase project.

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local` and add your Supabase project URL and keys. Never commit `.env.local`.
3. Apply database migrations once to a fresh Supabase project, or apply only migrations that are not yet recorded on an existing project.
4. Start the site with `npm run dev` and open `http://localhost:3000`.

## Environment variables

| Variable | Purpose | Visibility |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project endpoint | Public project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase browser authentication | Public/publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side database and private storage access | Secret; server only |

There are no WhatsApp API credentials or webhook variables in this application.

## Supabase setup

For a new, empty Supabase project, run `supabase/FRESH_PROJECT_SETUP.sql` once in the SQL Editor. This combines the previous five setup bundles into one file. The numbered files in `supabase/migrations/` remain the canonical history for existing projects. On an existing project, apply only migrations that have not already run. Never run the fresh-project setup against an existing database.

Create an administrator in Supabase Auth and assign its Auth user UUID in `staff_roles`:

```sql
insert into public.staff_roles(user_id, role)
values ('<auth-user-uuid>', 'admin');
```

For Google customer sign-in, enable Google in Supabase Authentication and add the local and production callback URLs to the Supabase redirect allow list: `http://localhost:3000/auth/callback` and `https://YOUR_DOMAIN/auth/callback`.

## Repair requests and workbook pricing

- Repair submissions are saved to the shared Supabase customer, questionnaire, and service request records, then appear in `/admin/requests`.
- The saved request includes a readable customer statement with the phone, reported issue, pickup details, and request reference.
- After the server saves the request and admin summary, the browser opens WhatsApp with that statement prefilled. The customer chooses whether to send it.
- Repair prices come from the repair workbooks imported in `/admin/imports`. `REPAIR_PRICE_MASTER.xlsx` has one `REPAIR_NET_PRICE_WIDE` sheet with one row per model and 18 repair charge columns. Missing or ambiguous prices produce a quote request.
- Admin → Repair pricing → Customize sets handling, pickup, and return charges and price increases for all phones, a brand, or selected phones. An increase can apply to one part or all parts. Service charges are added once per booking estimate.

Existing Supabase tables and historical non-repair records are retained. The current app no longer exposes Buy/Sell workflows or their APIs; dropping old database tables is a separate, data-destructive migration and has not been performed.

## Developer commands

```powershell
npm run dev
npm run build
npm run lint
npm test
```

## Multi-shop provider routing

For an existing database, apply unapplied migrations in order, including `202612180002_exclude_demo_providers.sql` and `202612180003_repair_pricing_customizations.sql`. For a fresh database, run `supabase/FRESH_PROJECT_SETUP.sql` once. Add each provider's verified map coordinates, repair coverage, and coverage radius in Admin → Service providers. Requests use browser geolocation only when the customer explicitly selects **Use current location**; text address remains required. Requests without consent or a matching covered shop stay in the central queue for manual assignment. Shop staff must first have an Auth account, then a super admin assigns the provider_staff role and a shop in Admin users. Shop staff see only assigned repair requests, their associated customer records, and read-only repair prices.


