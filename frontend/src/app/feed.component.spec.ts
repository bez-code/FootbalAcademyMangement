import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { FeedComponent } from './feed.component';

describe('FeedComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({
    imports: [FeedComponent],
    providers: [provideHttpClient(), provideHttpClientTesting()]
  }));

  it('creates a draft and refreshes the list after publishing', () => {
    const fixture = TestBed.createComponent(FeedComponent);
    fixture.componentRef.setInput('clubs', [{id:1, name:'باشگاه'}]);
    fixture.componentRef.setInput('branches', [{id:2, club:1}]);
    fixture.componentRef.setInput('teams', [{id:3, branch:2}]);
    fixture.componentRef.setInput('coaches', [{id:4, club:1}]);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/feed-posts/').flush([]);
    const feed = fixture.componentInstance;
    feed.title = 'تمرین'; feed.body = 'پاس'; feed.coachId = 4;
    feed.chooseTeam(3, true);
    feed.save();
    const create = http.expectOne('/api/feed-posts/');
    expect(create.request.body).toEqual({kind:"lesson", club:1, coach:4, teams:[3], session:null,
      title:'تمرین', body:'پاس', media_url:''});
    create.flush({id:9, status:'draft'});
    http.expectOne('/api/feed-posts/').flush([{id:9, club:1}]);
    feed.publish(9);
    http.expectOne('/api/feed-posts/9/publish/').flush({id:9, status:'published'});
    http.expectOne('/api/feed-posts/').flush([{id:9, club:1, status:'published'}]);
    expect(feed.posts[0]['status']).toBe('published');
    http.verify();
  });

  it('requests only the selected team preview', () => {
    const fixture = TestBed.createComponent(FeedComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    fixture.componentInstance.previewTeam(3);
    const request = http.expectOne(r => r.url === '/api/team-feed/' && r.params.get('team') === '3');
    request.flush([{id:9}]);
    expect(fixture.componentInstance.preview[0]['id']).toBe(9);
    http.verify();
  });

  it('selects a whole branch without duplicating individual teams', () => {
    const feed = TestBed.createComponent(FeedComponent).componentInstance;
    const teams = [{id:1},{id:2}];
    feed.chooseTeam(1,true);
    feed.toggleBranch(teams);
    expect(feed.teamIds).toEqual([1,2]);
    feed.toggleBranch(teams);
    expect(feed.teamIds).toEqual([]);
  });
});
