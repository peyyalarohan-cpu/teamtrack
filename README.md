# TeamTrack
Manage projects, assign issues, add comments, export CSV and administer team access. The server enforces roles and maintenance mode. The database schema and migrations are included.
## Local development
Use Node 24 and npm. Run `npm ci`, `npm test`, `npm run build` and `npm run dev`. For a fresh database apply each SQL file in drizzle/ in filename order with `npx wrangler d1 execute DB --local --persist-to .wrangler/state --config dist/server/wrangler.json --file <path-to-sql-file>` after building. In a local ignored `.dev.vars` file set TEAMTRACK_OWNER_EMAIL to the email of the simulated local owner (seedy@sites.test). Visit /signin-with-chatgpt?return_to=/ on the loopback dev server, then initialize the administrator and create member accounts. The owner bootstrap requires a matching trusted platform identity.
## Hosting requirements
Cloudflare D1 binding DB, migrations in drizzle/, HTTPS, and a gateway supplying verified ChatGPT identity for administrator bootstrap. Configure your own owner email in the worker environment. Member accounts use passwords. The included auth test exercises role enforcement, password changes and sessions against in-memory SQLite.

## License

Original project code is available under the [MIT License](LICENSE). Third-party components retain their respective licenses.
