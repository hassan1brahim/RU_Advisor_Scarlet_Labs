# Rutgers Schedule of Classes integration

Apply `db/migrations/001_soc_courses.sql` to the PostgreSQL database named by `DATABASE_URL`.
Then import a term explicitly:

```bash
npm run dev
curl -X POST http://localhost:3000/api/soc/import \
  -H "Content-Type: application/json" \
  -d '{"year":2026,"term":"9","campus":"NB"}'
```

The import replaces that term and campus in one transaction. Each Rutgers course object is retained
unchanged in a `jsonb` column; a few fields are copied into columns only to support local search.

```bash
curl "http://localhost:3000/api/soc/courses?year=2026&term=9&campus=NB&q=data"
```

The search route reads PostgreSQL only. It does not call Rutgers.
