import { Injectable, computed, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Geolocation, Position } from '@capacitor/geolocation';
import { Coordenada, dentroDelRadio, haversine } from './geo.utils';

export type EstadoGps = 'inactivo' | 'obteniendo' | 'activo' | 'error';
export type TipoError =
  | 'permiso_denegado'
  | 'gps_apagado'
  | 'sin_senal'
  | 'no_disponible'
  | 'desconocido';

export interface ErrorUbicacion {
  tipo: TipoError;
  titulo: string;
  detalle: string;
}

export interface EventoGeocerca {
  hora: string;
  texto: string;
}

const OPCIONES = { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 };

/**
 * Servicio de ubicación: obtiene la posición real del dispositivo con
 * @capacitor/geolocation (getCurrentPosition + watchPosition), pide y revisa
 * permisos y traduce los fallos a mensajes claros. También mantiene la
 * simulación de geofencing con Haversine.
 */
@Injectable({ providedIn: 'root' })
export class UbicacionService {
  readonly posicion = signal<Position | null>(null);
  readonly estado = signal<EstadoGps>('inactivo');
  readonly error = signal<ErrorUbicacion | null>(null);

  readonly rastreando = signal(false);
  readonly trayectoria = signal<Coordenada[]>([]);
  readonly actualizaciones = signal(0);
  readonly distanciaRecorrida = signal(0);

  // Geofencing
  readonly centro = signal<Coordenada | null>(null);
  readonly radio = signal(100);
  readonly eventos = signal<EventoGeocerca[]>([]);

  readonly coordenada = computed<Coordenada | null>(() => {
    const p = this.posicion();
    return p ? { lat: p.coords.latitude, lng: p.coords.longitude } : null;
  });

  readonly distanciaAlCentro = computed(() => {
    const c = this.coordenada();
    const centro = this.centro();
    return c && centro ? haversine(c, centro) : null;
  });

  /** null = no se puede evaluar todavía (falta posición o centro). */
  readonly dentro = computed<boolean | null>(() => {
    const c = this.coordenada();
    const centro = this.centro();
    return c && centro ? dentroDelRadio(c, centro, this.radio()) : null;
  });

  private idRastreo: string | null = null;
  private ultimoDentro: boolean | null = null;

  // ---------- Permisos ----------

  /** Revisa y, si hace falta, solicita el permiso de ubicación. */
  private async asegurarPermiso(): Promise<void> {
    let estado;
    try {
      estado = await Geolocation.checkPermissions();
    } catch {
      return; // El navegador no expone la Permissions API: el aviso saldrá al pedir la posición.
    }
    if (estado.location === 'granted' || estado.coarseLocation === 'granted') return;

    if (estado.location === 'denied' && Capacitor.isNativePlatform()) {
      // En Android, tras negarlo dos veces el sistema ya no vuelve a preguntar.
      throw { code: 1, message: 'User denied Geolocation' };
    }
    if (Capacitor.isNativePlatform()) {
      const r = await Geolocation.requestPermissions();
      if (r.location !== 'granted' && r.coarseLocation !== 'granted') {
        throw { code: 1, message: 'User denied Geolocation' };
      }
    }
  }

  // ---------- Una sola lectura ----------

  async obtenerUbicacion(): Promise<void> {
    this.error.set(null);
    this.estado.set('obteniendo');
    try {
      await this.asegurarPermiso();
      const p = await Geolocation.getCurrentPosition(OPCIONES);
      this.alRecibirPosicion(p, false);
      this.estado.set(this.rastreando() ? 'activo' : 'inactivo');
    } catch (e) {
      this.fallar(e);
    }
  }

  // ---------- Rastreo continuo (watchPosition) ----------

  async iniciarRastreo(): Promise<void> {
    if (this.rastreando()) return;
    this.error.set(null);
    this.estado.set('obteniendo');
    try {
      await this.asegurarPermiso();
      this.idRastreo = await Geolocation.watchPosition(OPCIONES, (pos, err) => {
        if (err || !pos) {
          this.fallarEnRastreo(err);
          return;
        }
        this.error.set(null);
        this.estado.set('activo');
        this.alRecibirPosicion(pos, true);
      });
      this.rastreando.set(true);
    } catch (e) {
      this.fallar(e);
    }
  }

  async detenerRastreo(): Promise<void> {
    if (this.idRastreo !== null) {
      await Geolocation.clearWatch({ id: this.idRastreo });
      this.idRastreo = null;
    }
    this.rastreando.set(false);
    if (this.estado() === 'activo') this.estado.set('inactivo');
  }

  limpiarTrayectoria(): void {
    this.trayectoria.set([]);
    this.distanciaRecorrida.set(0);
    this.actualizaciones.set(0);
  }

  // ---------- Geofencing ----------

  fijarCentro(c: Coordenada): void {
    this.centro.set(c);
    this.ultimoDentro = null;
    this.registrarTransicion();
  }

  fijarCentroEnMiUbicacion(): void {
    const c = this.coordenada();
    if (c) this.fijarCentro(c);
  }

  quitarCentro(): void {
    this.centro.set(null);
    this.ultimoDentro = null;
  }

  // ---------- Internos ----------

  private alRecibirPosicion(p: Position, contar: boolean): void {
    const anterior = this.coordenada();
    this.posicion.set(p);
    const actual = this.coordenada()!;
    if (contar) {
      this.actualizaciones.update((n) => n + 1);
      // Se ignoran saltos menores a la propia imprecisión para no inflar la distancia.
      if (anterior && haversine(anterior, actual) > Math.max(5, p.coords.accuracy / 2)) {
        this.distanciaRecorrida.update((d) => d + haversine(anterior, actual));
      }
      this.trayectoria.update((t) => [...t.slice(-299), actual]);
    }
    this.registrarTransicion();
  }

  private registrarTransicion(): void {
    const ahora = this.dentro();
    if (ahora === null) return;
    if (this.ultimoDentro !== ahora) {
      const hora = new Date().toLocaleTimeString('es-DO');
      const texto = ahora ? 'Entró a la zona' : 'Salió de la zona';
      this.eventos.update((e) => [{ hora, texto }, ...e].slice(0, 5));
      this.ultimoDentro = ahora;
    }
  }

  /**
   * Errores durante el rastreo: si son pasajeros (sin señal, timeout) el watch sigue
   * activo y se recupera solo cuando vuelva la señal; si son fatales (permiso retirado,
   * GPS apagado) se detiene.
   */
  private fallarEnRastreo(e: unknown): void {
    const info = this.traducirError(e);
    if (info.tipo === 'permiso_denegado' || info.tipo === 'gps_apagado') {
      this.fallar(e);
      return;
    }
    this.error.set(info);
    this.estado.set('error');
  }

  private fallar(e: unknown): void {
    this.error.set(this.traducirError(e));
    this.estado.set('error');
    this.rastreando.set(false);
    if (this.idRastreo !== null) {
      void Geolocation.clearWatch({ id: this.idRastreo });
      this.idRastreo = null;
    }
  }

  /** Convierte el error del plugin o del navegador en un mensaje entendible. */
  traducirError(e: unknown): ErrorUbicacion {
    const err = (e ?? {}) as { code?: number | string; message?: string };
    const msg = String(err.message ?? '').toLowerCase();
    const code = Number(err.code);

    if (code === 1 || /denied|permission|not authorized|no autorizado/.test(msg)) {
      return {
        tipo: 'permiso_denegado',
        titulo: 'Permiso de ubicación denegado',
        detalle:
          'Eterna necesita el permiso de ubicación. Actívalo en los ajustes del dispositivo o del navegador (Permisos → Ubicación → Permitir) y vuelve a intentarlo.',
      };
    }
    if (/not enabled|disabled|services are|gps is off|location off|turned off/.test(msg)) {
      return {
        tipo: 'gps_apagado',
        titulo: 'GPS desactivado',
        detalle: 'Los servicios de ubicación están apagados. Enciende el GPS del dispositivo y vuelve a intentarlo.',
      };
    }
    if (code === 3 || /timeout|timed out/.test(msg)) {
      return {
        tipo: 'sin_senal',
        titulo: 'Sin señal GPS',
        detalle:
          'No se obtuvo una posición a tiempo. Sal a un lugar abierto, aléjate de techos o paredes gruesas y reintenta.',
      };
    }
    if (code === 2 || /unavailable|position|network|no location/.test(msg)) {
      return {
        tipo: 'no_disponible',
        titulo: 'Ubicación no disponible',
        detalle:
          'El dispositivo no pudo determinar su posición (sin señal GPS o sin red). Revisa que el GPS esté activo y reintenta.',
      };
    }
    return {
      tipo: 'desconocido',
      titulo: 'No se pudo obtener la ubicación',
      detalle: err.message ? `Detalle técnico: ${err.message}` : 'Ocurrió un error inesperado.',
    };
  }
}
