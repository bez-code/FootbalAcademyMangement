import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { BillingComponent } from './billing.component';

describe('Billing', () => {
  beforeEach(()=>TestBed.configureTestingModule({
    imports:[BillingComponent],providers:[provideHttpClient(),provideHttpClientTesting()]
  }));
  it('scopes a custom program and submits its cycle once',()=>{
    const fixture=TestBed.createComponent(BillingComponent);
    const http=TestBed.inject(HttpTestingController);
    const panel=fixture.componentInstance;
    panel.club=7;
    panel.plans=[{id:2,kind:'custom',unit_amount:1001}];
    fixture.detectChanges();
    http.expectOne('/api/billing/?club=7').flush([]);
    Object.assign(panel.draft,{plan:2,percent:10,team:3,cycle_days:14,start:'2026-04-04',end:'2026-06-30'});
    expect(panel.net).toBe(901);
    spyOn(window,'confirm').and.returnValue(true);
    panel.submit('create');
    panel.submit('create');
    const req=http.expectOne('/api/billing/?club=7');
    expect(req.request.body.cycle_days).toBe(14);
    req.flush({id:1});
    http.verify();
  });
  it('totals unallocated expenses once within their branch',()=>{
    const panel=TestBed.createComponent(BillingComponent).componentInstance;
    panel.rows=[{branch:'A',team:'1',paid:5,spent:0,billed:12,balance:7},
      {branch:'A',team:'2',paid:6,spent:3,billed:6,balance:0}];
    expect(panel.groups[0].paid).toBe(11);
    expect(panel.groups[0].spent).toBe(3);
  });
});
