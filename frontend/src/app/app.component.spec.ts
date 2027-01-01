import {SessionReviewComponent} from './session-review.component';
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

  it('prefills only the overdue portion while keeping the player filter',()=>{
    const app=TestBed.createComponent(AppComponent).componentInstance;
    const http=TestBed.inject(HttpTestingController);
    app.page='invoices';
    app.filterPlayer=7;
    app.dueList('late');
    http.expectOne('/api/collections/?bucket=late&page=1&player=7').flush({
      count:1,results:[{id:2,player:7,balance:300,due_amount:95}]
    });
    app.collect(app.data.invoices[0]);
    expect(app.form['amount']).toBe(95);
    http.verify();
  });

  it('keeps unsent narrative changes private on close',()=>{
    const report=TestBed.createComponent(ReportDetailComponent).componentInstance;
    const http=TestBed.inject(HttpTestingController);
    report.report={id:7,status:'draft',strengths:'',next_steps:''} as Report;
    report.ngOnInit();
    http.expectOne('/api/skill-tests/').flush([]);
    http.expectOne('/api/drafts/report/7/').flush({payload:null});
    report.strengths='پاس کوتاه';
    report.ngOnDestroy();
    const save=http.expectOne('/api/drafts/report/7/');
    expect(save.request.method).toBe('PUT');
    expect(save.request.body.strengths).toBe('پاس کوتاه');
    save.flush(null);
    http.verify();
  });

  it('only counts evaluations for this session and advances past absent players',()=>{
    const review=TestBed.createComponent(SessionReviewComponent).componentInstance;
    const http=TestBed.inject(HttpTestingController);
    review.session=44;
    review.evaluations=[{session:43,player:1},{session:44,player:2}];
    review.ngOnInit();
    http.expectOne('/api/training-sessions/44/attendance/').flush({
      players:[1,2,3,4].map(player=>({player,name:'P'+player,status:player===3?'absent':'present'}))
    });
    http.expectOne('/api/drafts/review/44/').flush({payload:{1:{scores:{},observations:{},note:'تمرکز'}}});
    expect(review.draft.note).toBe('تمرکز');
    expect(review.done(1)).toBeFalse();
    expect(review.done(2)).toBeTrue();
    expect(review.pending.length).toBe(2);
    review.draft.scores={technical:3,tactical:2,physical:4,teamwork:5};
    review.submit();
    http.expectOne('/api/evaluations/').flush({session:44,player:1});
    http.expectOne('/api/drafts/review/44/').flush(null);
    expect(review.selected).toBe(4);
    expect(review.pending.length).toBe(1);
    http.verify();
  });

  it('creates the invoice before collecting and requires an explicit payment confirmation', () => {
    const app=TestBed.createComponent(AppComponent).componentInstance;
    const http=TestBed.inject(HttpTestingController);
    app.page='invoices';
    app.filterPlayer=12;
    app.open('invoices');
    expect(app.form['player']).toBe(12);
    Object.assign(app.form,{plan:2,period_start:'2026-07-01',period_end:'2026-07-31'});
    app.save(true);
    http.expectOne('/api/invoices/').flush({id:9,player:12,balance:85000});
    http.expectNone('/api/payments/');
    expect(app.modal).toBe('payments');
    expect(app.form['invoice']).toBe(9);
    expect(app.form['amount']).toBe(85000);
    http.expectOne('/api/invoices/?page=1&player=12').flush({results:[],count:0});
    http.expectOne('/api/finance-summary/').flush({});
    app.form['amount']=25000;
    app.save();
    const payment=http.expectOne('/api/payments/');
    expect(payment.request.body.invoice).toBe(9);
    expect(payment.request.body.amount).toBe(25000);
    payment.flush({id:222});
    expect(app.page).toBe('invoices');
    expect(app.filterPlayer).toBe(12);
    http.expectOne('/api/invoices/?page=1&player=12').flush({results:[],count:0});
    http.expectOne('/api/finance-summary/').flush({});
    http.verify();
  });

  it('keeps the active planner mounted when a session is created',()=>{
    const app=TestBed.createComponent(AppComponent).componentInstance;
    const http=TestBed.inject(HttpTestingController);
    app.page='drills';
    const selectSession=jasmine.createSpy();
    app.studio={selectSession};
    app.open('training-sessions');
    Object.assign(app.form,{title:'A',starts_at:'2026-08-03T11:00',coach:1,team:2});
    app.save();
    http.expectOne('/api/training-sessions/').flush({id:55,team:2});
    expect(selectSession).toHaveBeenCalledWith(55);
    expect(app.page).toBe('drills');
    http.verify();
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
