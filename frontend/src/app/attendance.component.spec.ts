import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AttendanceComponent } from './attendance.component';

describe('AttendanceComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({
    imports: [AttendanceComponent],
    providers: [provideHttpClient(), provideHttpClientTesting()]
  }));

  it('loads the roster and saves selected statuses', () => {
    const fixture = TestBed.createComponent(AttendanceComponent);
    fixture.componentRef.setInput('sessionId', 7);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const url = '/api/training-sessions/7/attendance/';
    http.expectOne(url).flush({session:7, coach_status:'late', players:[{player:2, name:'آزمایشی', status:''},{player:3,name:'بازیکن',status:'',attending:false}]});
    fixture.componentInstance.markAllPresent();
    fixture.componentInstance.save();
    const request = http.expectOne(url);
    expect(request.request.body).toEqual({entries:[{player:3,status:'excused'},{player:2,status:'present'}], coach_status:'late'});
    request.flush({session:7, coach_status:'late', players:[]});
    http.verify();
  });
});
