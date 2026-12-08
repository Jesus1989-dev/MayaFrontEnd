# Frontend de MAYA

React 19 + Vite + TanStack Query. Habla con el backend de este repositorio (`backend/`, maya-main) por `/api/v1`.

## Arrancar en local

1. Backend: desde la raíz, `bash herramientas/arrancar-maya-main.sh`. Usa el puerto 8081 y necesita Docker abierto y
   Java 25.
2. Frontend: en `frontend/`, `npm install` y `npm run dev`. Abre http://localhost:5173. El proxy de Vite manda `/api`
   al 8081.

| Comando | Para qué |
|---|---|
| `npm run dev` | Servidor de desarrollo en el 5173 |
| `npm test` | Pruebas de componentes y adaptadores (Vitest) |
| `npm run lint` | Oxlint |
| `npm run build` | Compilación del personal y del portal del paciente |
| `npm run build:app` | Portal del paciente para la app móvil (`dist-app/`) |
| `npm run api:tipos` | Regenera los tipos de `src/shared/api/v1/` desde `backend/api/*.yaml` |

## E2E

En `e2e/`: `npm install`, `npx playwright install chromium` y `npm test`. Las pruebas levantan el backend y un
frontend en el 5174 si no están arriba.

## Pendiente

Mientras dure la migración desde el prototipo, cada módulo tiene un `apiV1.ts` (adaptador a `/api/v1`), y el modo
viejo (`VITE_BACKEND=actual`, `npm run dev:actual`) sigue en el código. Ese modo apunta a un backend que no está en
este repositorio. Se quita cuando se retire el prototipo.
