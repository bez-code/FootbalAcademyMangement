import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ReportDetailComponent, Report } from './report-detail.component';
import { PlayerProfileComponent } from './player-profile.component';
import { AppComponent } from './app.component';

describe('Football academy workspace', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
  });

  it('plots observations by date and separates the best from the latest attempt', () => {
    const chart = TestBed.createComponent(PlayerProfileComponent).componentInstance;
    chart.tests=[{key:'custom_2',label:'Sprint',unit:'s',lower:true,minimum:0,maximum:60}];
    chart.profile={name:'A',tests:[],groups:[{team:'U12',season:'1',
      samples:[{day:'2026-01-01',values:[1,2,3,4]},{day:'2026-01-02',values:[2,2,3,4]},
               {day:'2026-01-05',values:[5,5,5,5]}],
      records:[{day:'2026-01-01',values:{custom_2:4.3}},{day:'2026-01-02',values:{custom_2:4.5}}]}]};
    expect(chart.points[1].x).toBe(117);
    expect(chart.points[0].value).toBe(2.5);
    chart.metric=0;
    expect(chart.points[0].value).toBe(1);
    expect(chart.results[0].best).toBe(4.3);
    expect(chart.results[0].last).toBe(4.5);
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

  it('compares only earlier published records for the same player and team', () => {
    const component = TestBed.createComponent(ReportDetailComponent).componentInstance;
    component.report = {player:1, team:4, period_end:'2026-04-30'} as Report;
    const past:Partial<Report> = {player:1, team:4, period_end:'2026-03-30', status:'published',
      development:{sprint20:4.5,controls:0}};
    component.history=[past,...[{team:3},{player:2},{status:'draft' as const},{period_end:'2026-05-30'}]
      .map(change=>({...past,...change,development:{sprint20:3,controls:9}}))];
    component.plan={sprint20:4,controls:1};
    expect(component.best('controls')).toBe(0);
    expect(component.improved('sprint20')).toBeTrue();
    expect(component.best('juggling')).toBeNull();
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
