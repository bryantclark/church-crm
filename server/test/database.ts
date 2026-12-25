import { execFileSync } from 'node:child_process'

/** Makes a fresh database. Expects a local Postgres whose superuser is postgres/postgres. */
export default () => {
  const env = { PGHOST: 'localhost', PGUSER: 'postgres', PGPASSWORD: 'postgres', ...process.env }
  execFileSync('dropdb', ['--if-exists', '--force', 'church_cards_test'], { env, stdio: 'pipe' })
  execFileSync('../db/create.sh', ['church_cards_test'], { env, stdio: ['pipe', 'pipe', 'inherit'] })
}
