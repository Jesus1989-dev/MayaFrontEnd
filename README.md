# MAYA — Frontend

Interfaz web del **expediente clínico integrado MAYA**: registro de pacientes, agenda, consulta médica, enfermería,
laboratorio, imagenología, administración, auditoría y **portal del paciente**.

El frontend consume el backend oficial **`maya-main`** a través de `/api/v1` con **JWT**. Este repositorio contiene
solo la aplicación web; el backend (Java 25 + Spring Boot + PostgreSQL) vive en el repositorio privado `maya-main`.

## Contenido

| Aplicación | Entrada | URL en desarrollo |
|---|---|---|
| App del personal | `index.html` | http://localhost:5173 |
| Portal del paciente (PWA) | `paciente.html` | http://localhost:5173/portal |
| App móvil (Capacitor) | portal empaquetado | ver [Builds y despliegue](#builds-y-despliegue) |

## Stack

- **React 19** + **TypeScript**
- **Vite 8** (dev server y build)
- **React Router 8**
- **TanStack Query 5** (datos, caché y mutaciones)
- **react-hook-form + Zod** (formularios y validación)
- **Vitest + Testing Library** (pruebas)
- **Oxlint** (lint)
- Tipos de la API generados con **openapi-typescript** desde los contratos OpenAPI del backend

## Requisitos

- Node.js LTS y npm
- Para ver datos reales, el backend `maya-main` corriendo en `http://localhost:8081` (Java 25, Docker con
  PostgreSQL 18, Mailpit y Orthanc)

## Arrancar en local

```bash
npm install
npm run dev
```

Abrir **http://localhost:5173**. Por defecto el frontend habla con `maya-main` en el **8081** mediante el proxy de
Vite, así que no hace falta configurar CORS ni URLs absolutas.

## Cómo se conecta con el backend `maya-main`

### 1. Direcciones y puertos

| Servicio | URL |
|---|---|
| Frontend (Vite) | http://localhost:5173 |
| API de `maya-main` | http://localhost:8081/api/v1 |
| Swagger | http://localhost:8081/swagger-ui.html |
| Salud | http://localhost:8081/actuator/health |
| Mailpit (correos de ejemplo) | http://localhost:8025 |
| PostgreSQL 18 (Docker) | `localhost:5433` |
| Orthanc (PACS) | http://localhost:8042 |

### 2. Proxy de Vite (desarrollo)

`vite.config.ts` reenvía `/api` y `/actuator` al backend:

- `npm run dev` → **8081** (`maya-main`, por defecto).
- `npm run dev:actual` → **8080** (backend anterior, solo para la migración).

El proxy **quita el encabezado `Origin`** de las peticiones porque `maya-main` solo acepta CORS desde `5173` y
`3000` (`maya.seguridad.cors.origenes`). Gracias al proxy, el navegador ve todo en el mismo origen, así que no aplica
CORS. Si levantas el frontend en otro puerto, el proxy sigue funcionando.

### 3. Variables de entorno

Se leen con el prefijo `VITE_` y se eligen por **modo de Vite**:

| Archivo | Se usa con | Para qué |
|---|---|---|
| (ninguno) | `npm run dev` | `VITE_BACKEND` vacío ⇒ **maya-main** |
| `.env.maya-main` | `npm run dev:maya-main` | Igual que el anterior; lo usa el frontend de las E2E (5174) |
| `.env.actual` | `npm run dev:actual` | `VITE_BACKEND=actual` ⇒ backend viejo (8080) |
| `.env.app` | `npm run build:app` | Portal para la app móvil: `VITE_API_URL` absoluta con HTTPS |

Variables disponibles:

| Variable | Ejemplo | Efecto |
|---|---|---|
| `VITE_BACKEND` | `maya-main` \| `actual` | Backend al que apunta el proxy y el adaptador de API |
| `VITE_API_URL` | `https://api.tu-hospital.mx` | Base absoluta de la API (app móvil / despliegues). Vacía = mismo origen |
| `VITE_PORTAL_BASE` | `/` | Base pública del portal en la compilación `app` |

> Los archivos `.env` versionados solo contienen selectores de modo; no incluyen secretos. Los `.env.local`
> están ignorados por git.

### 4. Autenticación con JWT

El flujo está en `src/shared/api/backend.ts`, `src/shared/api/cliente.ts` y `src/auth/sesion.ts`:

1. **Login** — `POST /api/v1/auth/login` con
   `{ institucionId, identificador, contrasena }`.
   La respuesta trae `tokenAcceso`, `expiraEn` y los datos del usuario (`LoginRespuesta`).
2. **Token** — se guarda en **`sessionStorage`**:
   - `maya:token-personal` para el personal.
   - `maya:token-portal` para el portal del paciente (son tokens distintos e intercambiables).
   Se guarda ahí, y no en `localStorage`, para que no quede en el equipo al cerrar la pestaña.
3. **Peticiones** — cada llamada a `/api/v1/**` viaja con `Authorization: Bearer <token>`.
4. **Sesión** — `GET /api/v1/auth/sesion` devuelve el usuario y sus roles; `GET /api/v1/instituciones` llena el
   selector de institución del login.
5. **Cierre de sesión** — `maya-main` no invalida el token en el servidor: basta con borrarlo del navegador.
6. **401** — si el token venció o fue revocado (baja, cambio de rol), se borra y la ruta protegida manda a `/login`.
   `maya-main` no renueva tokens: al vencer hay que volver a entrar.
7. **Portal** — las rutas `/api/v1/portal/**` usan el token del portal (`POST /api/v1/portal`, `GET /api/v1/portal/sesion`).

Los roles de `maya-main` se normalizan en el frontend (`MEDICO`, `RECEPCION`, `ENFERMERIA`, `LABORATORISTA`,
`RADIOLOGO` → `ESPECIALISTA_IMAGEN`, `ADMINISTRADOR` → `ADMIN`, etc.) y definen el menú y las rutas permitidas.

### 5. Errores `problem+json`

`maya-main` responde errores con `application/problem+json` y `type: urn:maya:error:<codigo>`. El cliente los
convierte en `ApiError { status, codigo, mensaje, errores, datos }` con un código estable para la interfaz
(`src/shared/api/backend.ts` → `codigoDeProblema`). Por ejemplo:

| `type` del backend | `codigo` en el frontend |
|---|---|
| `credenciales-incorrectas` | `CREDENCIALES_INVALIDAS` |
| `datos-invalidos` | `VALIDACION` |
| `curp-repetida` | `PACIENTE_DUPLICADO` |
| `nota-firmada` | `DOCUMENTO_FIRMADO` |
| `error-servidor` | `ERROR_INTERNO` |

### 6. Tipos generados desde OpenAPI

Los contratos `mvp1.yaml` … `mvp4.yaml` de `maya-main` se convierten en tipos de TypeScript:

```bash
npm run api:tipos
```

El script `scripts/tipos-api.mjs` busca el backend en la ruta indicada por `MAYA_API_DIR` o, si no existe, en
`../maya-main/backend`. El resultado (`src/shared/api/v1/mvp1.ts` … `mvp4.ts`) **sí** se versiona. Cada módulo tiene
un adaptador `apiV1.ts` que traduce los tipos del backend al modelo de la pantalla.

### 7. Arrancar `maya-main`

Desde el backend (requiere Docker y Java 25):

```bash
docker compose up -d          # PostgreSQL 18 (5433), Mailpit y Orthanc
./mvnw spring-boot:run -Dspring-boot.run.profiles=local,simuladores \
  "-Dspring-boot.run.arguments=--server.port=8081"
```

Al arrancar, Flyway crea el esquema y el perfil `local` carga los **datos de ejemplo** (pacientes, citas de hoy,
usuarios por rol). Las credenciales de prueba están en el backend (`CREDENCIALES-DEV.md` y `PACIENTES-EJEMPLO.md`);
no se publican aquí.

Si trabajas con este repositorio suelto (sin el backend al lado), el login solo funcionará cuando `maya-main` esté
arriba en el 8081. Para apuntar a otro host usa el proxy de Vite o `VITE_API_URL`.

## Scripts

| Comando | Para qué |
|---|---|
| `npm run dev` | Servidor de desarrollo en el 5173 (maya-main) |
| `npm run dev:actual` | Servidor de desarrollo contra el backend viejo (8080) |
| `npm run dev:maya-main` | Igual que `dev`, con `.env.maya-main` (frontend de las E2E) |
| `npm test` | Pruebas de componentes y adaptadores (Vitest) |
| `npm run test:watch` | Pruebas en modo interactivo |
| `npm run lint` | Oxlint |
| `npm run build` | Compila la app del personal y el portal (`dist/`) |
| `npm run build:app` | Portal para la app móvil (`dist-app/`) |
| `npm run build:portal` | Portal para publicar en Vercel (`dist-portal/`) |
| `npm run preview` | Sirve la compilación |
| `npm run api:tipos` | Regenera los tipos de `src/shared/api/v1/` |

## Estructura

```
src/
├── main.tsx, main-paciente.tsx     # entradas de la app del personal y del portal
├── app/                            # router y páginas de error
├── auth/                           # login, sesión, rutas protegidas
├── agenda/                         # agenda de citas (recepción)
├── pacientes/                      # registro y búsqueda de pacientes
├── enfermeria/                     # citas del día y somatometría
├── consulta/                       # consulta médica y nota SOAP
├── solicitud/                      # solicitud de estudios
├── laboratorio/                    # llegadas, agenda, trabajo, muestra y validación
├── gabinete/                       # imagenología: agenda, salas, estudio
├── programacion/                   # programación de estudios
├── resultados/                     # resultados y expediente
├── portal/                         # visibilidad y configuración del portal
├── administracion/                 # usuarios, altas, bajas
├── auditoria/                      # bitácora e historial
├── paciente/                       # portal del paciente (PWA)
└── shared/                         # API, layout, menús, estilos, accesibilidad
```

Cada módulo incluye su `api.ts` (modelo de la pantalla) y, si ya está migrado, `apiV1.ts` (adaptador a
`/api/v1`). Los tipos de `maya-main` viven en `src/shared/api/v1/`.

## Rutas principales

| Rol | Rutas |
|---|---|
| Recepción | `/recepcion/registro`, `/recepcion/buscar`, `/recepcion/agenda` |
| Enfermería | `/enfermeria/citas`, `/enfermeria/somatometria` |
| Médico | `/medico/citas`, `/medico/consulta`, `/medico/solicitud`, `/medico/expediente`, `/medico/resultados`, `/medico/portal` |
| Laboratorio | `/laboratorio/llegadas`, `/laboratorio/agenda`, `/laboratorio/trabajo`, `/laboratorio/muestra`, `/laboratorio/validar` |
| Gabinete / imagen | `/estudios/programar`, `/estudios/agenda`, `/gabinete/llegadas`, `/gabinete/salas`, `/imagen/agenda`, `/imagen/estudio` |
| Administración | `/admin/usuarios`, `/admin/alta`, `/admin/bajas`, `/admin/bitacora`, `/admin/portal` |
| Auditoría | `/auditoria/bitacora`, `/auditoria/expediente`, `/auditoria/usuarios` |
| Portal del paciente | `/portal` |

## Pruebas y calidad

```bash
npm test
npm run lint
npm run build
```

Las pruebas de pantallas simulan las rutas del backend anterior (`test.env` = `actual` en `vite.config.ts`); las de
`maya-main` usan `vi.stubEnv` o prueban directamente los adaptadores `apiV1.ts`.

Las pruebas E2E (Playwright) viven en el repositorio del monorepo (`e2e/`) y levantan el backend y un frontend en el
5174.

## Builds y despliegue

| Modo | Comando | Salida | Destino |
|---|---|---|---|
| Web (personal + portal) | `npm run build` | `dist/` | Servidor estático / Vercel |
| App móvil | `npm run build:app` | `dist-app/` | Capacitor (`mobile/`) |
| Solo portal | `npm run build:portal` | `dist-portal/` | Vercel |

`vercel.json` incluye:

- la reescritura de `/portal/**` hacia `paciente.html`;
- la reescritura de `/api/**` hacia el backend público;
- la reescritura SPA de todo lo demás hacia `index.html`.

> **Importante:** el `destination` de `/api/**` en `vercel.json` es un ejemplo (túnel de Cloudflare). Cámbialo por
> el dominio real de tu backend `maya-main` antes de desplegar; si el backend está detrás de otro origen, revisa
> también `maya.seguridad.cors.origenes`. En la app móvil, la base de la API se define con `VITE_API_URL`.

## Migración desde el backend anterior

Durante la migración conviven dos modos. Cada módulo migrado tiene un `apiV1.ts` que llama a `/api/v1` con JWT; el
modo antiguo (`VITE_BACKEND=actual`, cookie de sesión + CSRF) se conserva solo para comparar y se retirará al
terminar. `src/shared/api/backend.ts` decide en cada llamada qué backend y qué token usar.

## Notas

- La interfaz está en español y sigue el flujo de pantallas y el manual de identidad de MAYA.
- El portal del paciente es una PWA instalable (`public/portal/manifest.webmanifest` y `sw.js`); el service worker
  solo se activa en `https://` o `localhost`.
- Los datos de ejemplo y las credenciales de prueba se generan en el backend, no en este repositorio.
