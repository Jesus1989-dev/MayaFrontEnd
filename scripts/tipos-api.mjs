// Regenera los tipos de TypeScript de la API de maya-main a partir de sus contratos OpenAPI (mvp1.yaml a mvp4.yaml).
// Uso: npm run api:tipos (después de actualizar maya-main).
//
// openapi-typescript necesita TypeScript 5 y el proyecto usa TypeScript 7, así que se ejecuta aparte con npx
// sin agregarlo a las dependencias. El resultado (src/shared/api/v1/mvpN.ts) sí se guarda en el repositorio.
import { execFileSync } from 'node:child_process'

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx'
for (const n of [1, 2, 3, 4]) {
  execFileSync(
    npx,
    [
      '-y',
      '-p', 'typescript@5',
      '-p', 'openapi-typescript@7',
      'openapi-typescript',
      `../backend/api/mvp${n}.yaml`,
      '-o', `src/shared/api/v1/mvp${n}.ts`,
    ],
    { stdio: 'inherit', shell: process.platform === 'win32' },
  )
}
