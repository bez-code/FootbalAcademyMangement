import { ApplicationConfig } from '@angular/core';
import { provideHttpClient, withInterceptors, withXsrfConfiguration } from '@angular/common/http';

export const appConfig: ApplicationConfig = {
  providers: [provideHttpClient(
    withXsrfConfiguration({cookieName:'csrftoken',headerName:'X-CSRFToken'}),
    withInterceptors([(req,next)=>{
      const club=sessionStorage.getItem('club');
      return next(club && req.url.startsWith('/api/') && req.url!=='/api/session/'
        ? req.clone({setHeaders:{'X-Club':club}}) : req);
    }])
  )]
};
