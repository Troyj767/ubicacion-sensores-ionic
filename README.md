# Ubicación y sensores · Ionic + Capacitor

**Tarea VI · Unidad VI – Servicios de Localización y Sensores**
Programación de Dispositivos Móviles (ISW-307) · Universidad Abierta para Adultos (UAPA)
**Autor:** Erasmo José Minaya Taveras · Matrícula 100076710

Aplicación Ionic 8 / Angular 20 / Capacitor 9 que usa el **GPS y el acelerómetro reales del dispositivo**.
No hay coordenadas simuladas: todas las posiciones vienen de `@capacitor/geolocation`.
La única «simulación» es la de la geocerca: el centro y el radio se definen a mano y se comparan (fórmula de Haversine) con la posición real.

## Requisitos de la tarea → dónde están

| Requisito | Implementación |
|---|---|
| Latitud, longitud y precisión | Tarjeta «Ubicación actual» · `UbicacionService.obtenerUbicacion()` (`Geolocation.getCurrentPosition`, alta precisión) |
| Mapa interactivo Leaflet.js + OpenStreetMap con marcador | `ubicacion.page.ts` (`L.map`, `L.tileLayer`, marcador en la posición del usuario, círculo de precisión, ruta recorrida) |
| Seguimiento continuo con `watchPosition()` | `UbicacionService.iniciarRastreo()` / `detenerRastreo()` (`Geolocation.watchPosition`), con recorrido y velocidad |
| Manejo de errores: sin señal GPS, permiso denegado, GPS apagado | `UbicacionService.asegurarPermiso()` y `traducirError()` → tarjeta de error con mensaje y botón «Reintentar» |
| Geofencing con Haversine | `geo.utils.ts` (`haversine`, `dentroDelRadio`) + tarjeta «Geocerca (Haversine)»: centro, radio ajustable, distancia, veredicto DENTRO/FUERA y registro de entradas y salidas |
| Sensor con `@capacitor/motion` | `movimiento.service.ts`: acelerómetro (x, y, z, magnitud, «en movimiento / quieto») y orientación (α, β, γ) |

## Estructura

```
src/app/ubicacion/
  geo.utils.ts            Haversine, dentroDelRadio, formato de distancias
  ubicacion.service.ts    GPS, permisos, watchPosition, errores, geocerca (signals)
  movimiento.service.ts   @capacitor/motion
  ubicacion.page.*        Pantalla (mapa Leaflet, tarjetas)
docs/capturas/            Capturas de pantalla tomadas en el teléfono
docs/AndroidManifest-permisos.xml
```

## Ejecutar en el navegador (PC)

```powershell
npm install
npm start
```
Abrir `http://localhost:4200/ubicacion` y permitir la ubicación.
Una PC no tiene GPS: Chrome estima la posición por Wi-Fi/IP y puede errar cientos de metros, y el acelerómetro no existe (la pantalla lo avisa).
Para ver un error en Chrome: candado de la barra de direcciones → Ubicación → **Bloquear** → recargar → «Obtener ubicación».

## Ejecutar en un teléfono Android (GPS y sensores reales)

Requisitos: **Node 24 o superior**, Android Studio y un teléfono con depuración USB.

```powershell
npm install
npx ng build
npx cap add android
```
1. Agregar los permisos de `docs/AndroidManifest-permisos.xml` en `android/app/src/main/AndroidManifest.xml`.
2. `npx cap sync android`
3. Abrir la carpeta `android` en Android Studio, elegir el teléfono físico y pulsar **Run**.

Tras cada cambio de código: `npx ng build` y `npx cap sync android`.
Para probar errores en el teléfono: apagar el GPS desde el panel rápido o negar el permiso de ubicación a la app.

## Notas

- Los mosaicos del mapa se descargan de OpenStreetMap, por lo que el mapa necesita internet; si no hay red la app lo avisa y el resto de funciones sigue activo.
- `@capacitor/motion` usa el evento `devicemotion` del WebView; en iOS pide permiso explícito.
- Verificado: `ng build` sin errores, 15 pruebas automáticas (Playwright) y prueba real en un teléfono Android con GPS (precisión de ±3 a ±20 m).

## Evidencias

Capturas en `docs/capturas/`. Video de demostración: **ENLACE_AL_VIDEO** (reemplazar al subirlo).
