# Compilación de la app móvil (npm run build:app → dist-app/, la empaqueta Capacitor desde mobile/).
# El portal es toda la app (sin /portal) y llama al backend por su dominio con HTTPS.
VITE_PORTAL_BASE=/
# Cambia esto por el dominio real del backend antes de compilar la app.
VITE_API_URL=https://api.ejemplo-hospital.mx

# La app usa el backend oficial maya-main (/api/v1 con JWT).
VITE_BACKEND=maya-main
