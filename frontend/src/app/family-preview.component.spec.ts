import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { FamilyPreviewComponent } from './family-preview.component';

describe('Family dashboard', () => {
  it('requires a decision for an upcoming plan and supports a changed answer',()=>{
    TestBed.configureTestingModule({imports:[FamilyPreviewComponent],providers:[provideHttpClient(),provideHttpClientTesting()]});
    const http=TestBed.inject(HttpTestingController);
    const fixture=TestBed.createComponent(FamilyPreviewComponent);
    const panel=fixture.componentInstance;
    panel.choose(1);
    http.expectOne('/api/family/players/1/').flush({player:1,schedule:[{id:7,version:2,open:true,attending:null,
      starts_at:new Date(Date.now()+3600000).toISOString()}]});
    const practice=panel.requiredReply!;
    panel.respond(practice,false);
    const request=http.expectOne('/api/family/1/reply/7/');
    expect(request.request.body).toEqual({version:2,attending:false});
    request.flush({attending:false});
    expect(panel.requiredReply).toBeUndefined();
    panel.respond(practice,true);
    http.expectOne('/api/family/1/reply/7/').flush({attending:true});
    expect(practice.attending).toBeTrue();
    http.verify();
  });
  it('ignores stale replies and clears private data on failure or unlink', () => {
    TestBed.configureTestingModule({
      imports:[FamilyPreviewComponent],
      providers:[provideHttpClient(), provideHttpClientTesting()]
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(FamilyPreviewComponent);
    const panel = fixture.componentInstance;
    const children = [{id:1,full_name:'A'}, {id:2,full_name:'B'}];
    fixture.componentRef.setInput('players', children);
    fixture.detectChanges();
    const first = http.expectOne('/api/family/players/1/');
    panel.choose(2);
    const data = {schedule:[], history:[], reports:[], fees:[], balance:0};
    http.expectOne('/api/family/players/2/').flush({...data,player:2});
    first.flush({...data,player:1});
    fixture.componentRef.setInput('players', [...children]);
    fixture.detectChanges();
    expect(panel.dashboard?.player).toBe(2);
    panel.choose(2);
    http.expectOne('/api/family/players/2/').flush({}, {status:404,statusText:'Missing'});
    expect(panel.dashboard).toBeNull();
    expect(panel.error).toBeTruthy();
    fixture.componentRef.setInput('players', []);
    fixture.detectChanges();
    expect(panel.playerId).toBe(0);
    http.verify();
  });
});
