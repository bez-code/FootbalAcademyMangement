import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { FamilyPreviewComponent } from './family-preview.component';

describe('Family dashboard', () => {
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
