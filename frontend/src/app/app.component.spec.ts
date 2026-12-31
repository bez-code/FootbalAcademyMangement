import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AppComponent } from './app.component';

describe('Football academy workspace', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
  });

  it('keeps only open invoices for the last selected player', () => {
    const app = TestBed.createComponent(AppComponent).componentInstance;
    const http = TestBed.inject(HttpTestingController);
    app.selectPayer(1);
    app.selectPayer(2);
    http.expectOne('/api/invoices/?player=2').flush([{id:3,balance:0},{id:4,balance:25}]);
    http.expectOne('/api/invoices/?player=1').flush([{id:2,balance:10}]);
    expect(app.unpaid.map(row => row['id'])).toEqual([4]);
    http.verify();
  });

  it('loads records and shows the dashboard', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/finance-summary/').flush({invoiced:0, paid:0, outstanding:0, expenses:0, tuition_net:0});
    http.expectNone('/api/invoices/');
    http.expectNone('/api/payments/');
    for (const resource of fixture.componentInstance.resources.filter(r=>r!=='payments' && r!=='invoices')) {
      http.expectOne('/api/' + resource + '/').flush([]);
    }
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('داشبورد باشگاه');
    http.verify();
  });

  it('counts players separately from team memberships', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const component = fixture.componentInstance;
    component.data.players = [{id: 1, club: 2, full_name: 'آزمایشی'}];
    component.data.memberships = [{id: 1, player: 1, team: 3}, {id: 2, player: 1, team: 4}];
    component.selectedClub = 2;
    expect(component.rows('players').length).toBe(1);
    expect(component.rows('memberships').length).toBe(2);
  });
});
