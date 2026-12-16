import { Injectable, signal } from '@angular/core';
import { PluginListenerHandle } from '@capacitor/core';
import { Motion } from '@capacitor/motion';

export interface Vector {
  x: number;
  y: number;
  z: number;
}

const GRAVEDAD = 9.81;
const UMBRAL_MOVIMIENTO = 1.5; // m/s² de diferencia respecto a la gravedad

/**
 * Sensor de movimiento con @capacitor/motion: acelerómetro (con gravedad) y
 * orientación (giro del dispositivo). Se actualiza ~10 veces por segundo.
 */
@Injectable({ providedIn: 'root' })
export class MovimientoService {
  readonly activo = signal(false);
  readonly aceleracion = signal<Vector>({ x: 0, y: 0, z: 0 });
  readonly magnitud = signal(0);
  readonly enMovimiento = signal(false);
  readonly orientacion = signal<{ alpha: number; beta: number; gamma: number } | null>(null);
  readonly sinDatos = signal(false);
  readonly mensaje = signal<string | null>(null);

  private escuchaAccel: PluginListenerHandle | null = null;
  private escuchaOrient: PluginListenerHandle | null = null;
  private ultimo = 0;
  private temporizador: ReturnType<typeof setTimeout> | null = null;

  async iniciar(): Promise<void> {
    if (this.activo()) return;
    this.mensaje.set(null);
    this.sinDatos.set(false);

    // iOS exige un permiso explícito para el sensor; en Android y escritorio no hace falta.
    const dme = (window as any).DeviceMotionEvent;
    const esIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
    if (esIOS && dme && typeof dme.requestPermission === 'function') {
      try {
        if ((await dme.requestPermission()) !== 'granted') {
          this.mensaje.set('Permiso del sensor de movimiento denegado. Actívalo en los ajustes.');
          return;
        }
      } catch {
        this.mensaje.set('No se pudo pedir el permiso del sensor de movimiento.');
        return;
      }
    }

    try {
      this.escuchaAccel = await Motion.addListener('accel', (e) => {
        const ahora = Date.now();
        if (ahora - this.ultimo < 100) return;
        this.ultimo = ahora;
        const a = e.accelerationIncludingGravity;
        // Los equipos sin sensor (PC) emiten un evento con valores null: se ignora.
        if (!a || a.x == null || a.y == null || a.z == null) return;
        this.sinDatos.set(false);
        if (this.temporizador) clearTimeout(this.temporizador);
        const m = Math.sqrt(a.x ** 2 + a.y ** 2 + a.z ** 2);
        this.aceleracion.set({ x: a.x, y: a.y, z: a.z });
        this.magnitud.set(m);
        this.enMovimiento.set(Math.abs(m - GRAVEDAD) > UMBRAL_MOVIMIENTO);
      });
      this.escuchaOrient = await Motion.addListener('orientation', (o) => {
        if (o.alpha == null && o.beta == null && o.gamma == null) return;
        this.orientacion.set({ alpha: o.alpha, beta: o.beta, gamma: o.gamma });
      });
      this.activo.set(true);
      // Si en 2,5 s no llega ningún dato, el equipo no tiene acelerómetro (típico en PC).
      this.temporizador = setTimeout(() => {
        if (this.magnitud() === 0) this.sinDatos.set(true);
      }, 2500);
    } catch (e) {
      this.mensaje.set('El sensor de movimiento no está disponible en este dispositivo.');
    }
  }

  async detener(): Promise<void> {
    if (this.temporizador) clearTimeout(this.temporizador);
    await this.escuchaAccel?.remove();
    await this.escuchaOrient?.remove();
    this.escuchaAccel = this.escuchaOrient = null;
    this.activo.set(false);
    this.enMovimiento.set(false);
  }
}
