import { AfterViewInit, Component, ElementRef, OnDestroy, ViewChild, effect, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import {
  IonButton, IonCard, IonCardContent, IonContent, IonHeader, IonIcon, IonRange, IonTitle, IonToolbar,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  locateOutline, navigateOutline, stopCircleOutline, radioOutline, pulseOutline, trashOutline, warningOutline, locationOutline,
} from 'ionicons/icons';
import * as L from 'leaflet';
import { formatoDistancia } from './geo.utils';
import { MovimientoService } from './movimiento.service';
import { UbicacionService } from './ubicacion.service';

@Component({
  selector: 'app-ubicacion',
  templateUrl: './ubicacion.page.html',
  styleUrl: './ubicacion.page.scss',
  imports: [DatePipe, IonButton, IonCard, IonCardContent, IonContent, IonHeader, IonIcon, IonRange, IonTitle, IonToolbar],
})
export class UbicacionPage implements AfterViewInit, OnDestroy {
  readonly gps = inject(UbicacionService);
  readonly mov = inject(MovimientoService);
  readonly formato = formatoDistancia;

  @ViewChild('mapa', { static: true }) mapaEl!: ElementRef<HTMLDivElement>;

  private mapa?: L.Map;
  private marcador?: L.CircleMarker;
  private precision?: L.Circle;
  private ruta?: L.Polyline;
  private zona?: L.Circle;
  private centrado = false;
  tilesFallan = false;

  constructor() {
    addIcons({ locateOutline, navigateOutline, stopCircleOutline, radioOutline, pulseOutline, trashOutline, warningOutline, locationOutline });

    // Cada vez que cambian las señales, se refresca el mapa.
    effect(() => {
      const p = this.gps.posicion();
      const ruta = this.gps.trayectoria();
      const centro = this.gps.centro();
      const radio = this.gps.radio();
      const dentro = this.gps.dentro();
      if (!this.mapa) return;
      this.dibujarUsuario(p);
      this.ruta?.setLatLngs(ruta.map((c) => [c.lat, c.lng] as L.LatLngTuple));
      this.dibujarZona(centro, radio, dentro);
    });
  }

  ngAfterViewInit(): void {
    this.mapa = L.map(this.mapaEl.nativeElement, { zoomControl: true }).setView([19.4517, -70.697], 13);
    // Mapa base de OpenStreetMap
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    })
      .on('tileerror', () => (this.tilesFallan = true))
      .on('tileload', () => (this.tilesFallan = false))
      .addTo(this.mapa);
    this.ruta = L.polyline([], { color: '#f28c28', weight: 4, opacity: 0.85 }).addTo(this.mapa);
    // Toque en el mapa = nuevo centro de la geocerca (para probar «dentro / fuera»).
    this.mapa.on('click', (e: L.LeafletMouseEvent) => this.gps.fijarCentro({ lat: e.latlng.lat, lng: e.latlng.lng }));
    setTimeout(() => this.mapa?.invalidateSize(), 300);
  }

  ionViewDidEnter(): void {
    setTimeout(() => this.mapa?.invalidateSize(), 100);
  }

  ngOnDestroy(): void {
    void this.gps.detenerRastreo();
    void this.mov.detener();
    this.mapa?.remove();
  }

  private dibujarUsuario(p: ReturnType<UbicacionService['posicion']>): void {
    if (!p || !this.mapa) return;
    const ll: L.LatLngTuple = [p.coords.latitude, p.coords.longitude];
    if (!this.marcador) {
      this.precision = L.circle(ll, { radius: p.coords.accuracy, color: '#8eb6e2', weight: 1, fillOpacity: 0.12 }).addTo(this.mapa);
      this.marcador = L.circleMarker(ll, { radius: 9, color: '#fff', weight: 3, fillColor: '#2d7ff9', fillOpacity: 1 })
        .bindTooltip('Tú estás aquí')
        .addTo(this.mapa);
    } else {
      this.marcador.setLatLng(ll);
      this.precision?.setLatLng(ll).setRadius(p.coords.accuracy);
    }
    if (!this.centrado || this.gps.rastreando()) {
      this.mapa.setView(ll, this.centrado ? this.mapa.getZoom() : 17);
      this.centrado = true;
    }
  }

  private dibujarZona(centro: { lat: number; lng: number } | null, radio: number, dentro: boolean | null): void {
    if (!this.mapa) return;
    if (!centro) {
      this.zona?.remove();
      this.zona = undefined;
      return;
    }
    const color = dentro === null ? '#c9a66b' : dentro ? '#7fc79a' : '#e0675a';
    if (!this.zona) {
      this.zona = L.circle([centro.lat, centro.lng], { radius: radio, color, weight: 2, fillColor: color, fillOpacity: 0.18 }).addTo(this.mapa);
    } else {
      this.zona.setLatLng([centro.lat, centro.lng]).setRadius(radio).setStyle({ color, fillColor: color });
    }
  }

  cambiarRadio(ev: Event): void {
    this.gps.radio.set(Number((ev as CustomEvent).detail.value));
  }

  alternarRastreo(): void {
    this.gps.rastreando() ? void this.gps.detenerRastreo() : void this.gps.iniciarRastreo();
  }

  alternarSensor(): void {
    this.mov.activo() ? void this.mov.detener() : void this.mov.iniciar();
  }

  n(v: number | null | undefined, d = 1): string {
    return v == null ? '—' : v.toFixed(d).replace('.', ',');
  }
}
