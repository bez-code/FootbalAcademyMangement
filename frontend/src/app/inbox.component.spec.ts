import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { InboxComponent } from './inbox.component';

describe('Family inbox', () => {
  it('updates unread count after explicit confirmation and clears stale data on denial', () => {
    TestBed.configureTestingModule({imports:[InboxComponent],
      providers:[provideHttpClient(), provideHttpClientTesting()]});
    const fixture=TestBed.createComponent(InboxComponent);
    const http=TestBed.inject(HttpTestingController);
    const row={id:5,name:'نمونه',title:'تمرین',created_at:'2026-04-04T12:00:00Z',read_at:null};
    fixture.detectChanges();
    http.expectOne('/api/inbox/').flush([row]);
    const panel=fixture.componentInstance;
    panel.open=true;
    fixture.detectChanges();
    expect(panel.unread).toBe(1);
    fixture.nativeElement.querySelector('article button').click();
    const read=http.expectOne('/api/inbox/5/read/');
    expect(read.request.method).toBe('POST');
    read.flush(null,{status:204,statusText:'No Content'});
    http.expectOne('/api/inbox/').flush([{...row,read_at:row.created_at}]);
    expect(panel.unread).toBe(0);
    panel.load();
    http.expectOne('/api/inbox/').flush({}, {status:403,statusText:'Forbidden'});
    expect(panel.messages).toEqual([]);
    fixture.destroy();
    http.verify();
  });
});
