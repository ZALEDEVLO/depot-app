import { InjectionToken } from '@angular/core';
import { Capacitor } from '@capacitor/core';

export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', {
  providedIn: 'root',
  factory: () =>
    Capacitor.isNativePlatform()
      ? 'https://depot-mamadou.pythonanywhere.com/api'
      : '/api',
});
