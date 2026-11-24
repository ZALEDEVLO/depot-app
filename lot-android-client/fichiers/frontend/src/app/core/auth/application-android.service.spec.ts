import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ApplicationAndroidService } from './application-android.service';
import { AuthService } from './auth.service';
import { API_BASE_URL } from '../config/api.config';
describe('Accès authentifié au téléchargement APK',()=>{
  let service:ApplicationAndroidService;let http:HttpTestingController;
  beforeEach(()=>{TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting(),{provide:API_BASE_URL,useValue:'/api'},{provide:AuthService,useValue:{obtenirJetonAcces:()=> 'jeton-client'}}]});service=TestBed.inject(ApplicationAndroidService);http=TestBed.inject(HttpTestingController);});
  afterEach(()=>http.verify());
  it('vérifie la disponibilité avec le jeton sans URL APK publique',async()=>{
    const p=firstValueFrom(service.consulter());const q=http.expectOne('/api/comptes/application-android/');expect(q.request.headers.get('Authorization')).toBe('Bearer jeton-client');q.flush({disponible:false});expect(await p).toEqual({disponible:false});
  });
  it('télécharge le fichier binaire avec la session du client',async()=>{
    const p=firstValueFrom(service.telecharger());const q=http.expectOne('/api/comptes/application-android/telecharger/');expect(q.request.responseType).toBe('blob');expect(q.request.withCredentials).toBe(true);q.flush(new Blob(['APK']));expect((await p).size).toBe(3);
  });
});
