import { execFileSync } from 'node:child_process'

/** Makes a fresh database. Expects a local Postgres whose superuser is postgres/postgres. */
export default () => {
  const env = { PGHOST: 'localhost', PGUSER: 'postgres', PGPASSWORD: 'postgres', ...process.env }
  execFileSync('dropdb', ['--if-exists', '--force', 'church_cards_test'], { env, stdio: 'pipe' })
  execFileSync('../db/create.sh', ['church_cards_test'], { env, stdio: ['pipe', 'pipe', 'inherit'] })
  execFileSync(
    'psql',
    [
      '-qd',
      'church_cards_test',
      '-c',
      `insert into address_point (address, city, state, zip, location)
    select n || ' Point St', 'Dayton', 'OH', '45402', st_point(-83 - n * 0.001, 39, 4326) from generate_series(1, 3) n`,
    ],
    { env },
  )
}
