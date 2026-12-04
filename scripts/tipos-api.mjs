// Regenera los tipos de TypeScript de la API de maya-main a partir de sus contratos OpenAPI (mvp1.yaml a mvp4.yaml).
// Uso: npm run api:tipos (después de actualizar maya-main).
//
// openapi-typescript necesita TypeScript 5 y el proyecto usa TypeScript 7, así que se ejecuta aparte con npx
// sin agregarlo a las dependencias. El resultado (src/shared/api/v1/mvpN.ts) sí se guarda en el repositorio.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

// Ruta al backend maya-main. Por defecto, el hermano `../maya-main/backend`; se puede cambiar con MAYA_API_DIR.
const backend = resolve(process.env.MAYA_API_DIR ?? '../maya-main/backend')
const apiDir = resolve(backend, 'api')
if (!existsSync(apiDir)) {
  console.error(`No encuentro los contratos OpenAPI en ${apiDir}`)
  console.error('Define MAYA_API_DIR con la ruta a maya-main/backend, por ejemplo:')
  console.error('  MAYA_API_DIR=C:\\ruta\\a\\maya-main\\backend npm run api:tipos')
  process.exit(1)
}

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx'
for (const n of [1, 2, 3, 4]) {
  execFileSync(
    npx,
    [
      '-y',
      '-p', 'typescript@5',
      '-p', 'openapi-typescript@7',
      'openapi-typescript',
      resolve(apiDir, `mvp${n}.yaml`),
      '-o', `src/shared/api/v1/mvp${n}.ts`,
    ],
    { stdio: 'inherit', shell: process.platform === 'win32' },
  )
}
