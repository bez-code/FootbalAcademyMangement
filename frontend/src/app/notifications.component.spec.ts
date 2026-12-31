import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { NotificationsComponent } from './notifications.component';

describe('NotificationsComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({
    imports: [NotificationsComponent],
    providers: [provideHttpClient(), provideHttpClientTesting()]
  }));

  it('queues a batch and requests simulated processing', () => {
    const fixture = TestBed.createComponent(NotificationsComponent);
    fixture.componentRef.setInput('clubs', [{id:1}]);
    fixture.componentRef.setInput('branches', [{id:2, club:1}]);
    fixture.componentRef.setInput('teams', [{id:3, branch:2}]);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/notification-batches/').flush([]);
    const component = fixture.componentInstance;
    component.channel='sms'; component.title = 'تمرین'; component.body = 'جلسه فردا'; component.chooseTeam(3, true);
    component.queue();
    http.expectOne('/api/notification-batches/preview/').flush([{id:7, full_name:'نمونه'}]);
    expect(component.recipients?.length).toBe(1);
    component.queue();
    const create = http.expectOne('/api/notification-batches/');
    expect(create.request.body).toEqual({request_id:jasmine.any(String),club:1, teams:[3], channel:'sms', title:'تمرین', body:'جلسه فردا'});
    create.flush({id:9});
    http.expectOne('/api/notification-batches/').flush([]);
    component.simulate(9);
    http.expectOne('/api/notification-batches/9/simulate/').flush({});
    http.expectOne('/api/notification-batches/').flush([]);
    expect(component.notice).toContain('ارسال نشد');
    http.verify();
  });
});
