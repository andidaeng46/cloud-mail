// Runs only in the production build, before Wrangler reads the project.
import {readFileSync, writeFileSync} from 'node:fs'
const pair = process.env.MAIL_STORAGE_BINDINGS ?? ''
if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}:[a-f0-9]{32}$/i.test(pair)) {
  throw new Error('Missing or invalid production storage bindings')
}
const [database, namespace] = pair.split(':')
const file = new URL('./wrangler.toml', import.meta.url)
const source = readFileSync(file, 'utf8')
if (/^\s*\[\[(?:d1_databases|kv_namespaces)\]\]/m.test(source) ||
    !/^name = "cloud-mail"/m.test(source) ||
    !/^keep_vars = true/m.test(source) ||
    !/^name = "forward"/m.test(source) ||
    /^name = "email"/m.test(source)) {
  throw new Error('Review changed Worker bindings before deployment')
}
writeFileSync(file, source + `

[[d1_databases]]
binding = "db"
database_name = "dstore-mail-db"
database_id = "${database}"

[[kv_namespaces]]
binding = "kv"
id = "${namespace}"

[[send_email]]
name = "email"
`)
