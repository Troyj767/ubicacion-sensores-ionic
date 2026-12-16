import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', redirectTo: 'ubicacion', pathMatch: 'full' },
  { path: 'ubicacion', loadComponent: () => import('./ubicacion/ubicacion.page').then((m) => m.UbicacionPage) },
];
