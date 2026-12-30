import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { AccountComponent } from './app/account.component';

bootstrapApplication(AccountComponent, appConfig)
  .catch((err) => console.error(err));
