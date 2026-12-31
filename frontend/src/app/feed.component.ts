import { Component, Input, OnChanges } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';

type Row = Record<string, any>;
@Component({
  selector:'app-feed', standalone:true, imports:[FormsModule],
  templateUrl:'./feed.component.html', styleUrl:'./feed.component.css'
})
export class FeedComponent implements OnChanges {
  @Input() canSeePlayers = false;
  @Input() clubs: Row[] = [];
  @Input() branches: Row[] = [];
  @Input() teams: Row[] = [];
  @Input() coaches: Row[] = [];
  @Input() sessions: Row[] = [];
  @Input() selectedClub = 0;
  clubId = 0;
  teamId = 0;
  teamIds: number[] = [];
  posts: Row[] = [];
  preview: Row[] = [];
  kind = 'lesson';
  get audience() {
    return this.branches.filter(b=>b['club']===this.clubId)
      .map(branch=>({branch, teams:this.teams.filter(t=>t['branch']===branch['id'])}))
      .filter(group=>group.teams.length);
  }
  selected(teams:Row[]) { return teams.every(t=>this.teamIds.includes(t['id'])); }
  toggleBranch(teams:Row[]) {
    const checked = !this.selected(teams);
    teams.forEach(t=>this.chooseTeam(t['id'],checked));
  }
  readStatus(post:Row) {
    post['checking']=true; this.error='';
    this.http.get<Row[]>('/api/feed-posts/'+post['id']+'/reads/').subscribe({
      next:rows=>{
        post['checking']=false;
        post['readers']=rows;
        post['count']=rows.filter(row=>row['read_at']).length;
      },
      error:()=>{post['checking']=false; post['readers']=null; this.error='دریافت وضعیت مطالعه انجام نشد.';}
    });
  }
  stamp(value:string) {
    return new Date(value).toLocaleString('fa-IR',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Tehran'});
  }
  title = '';
  body = '';
  mediaUrl = '';
  coachId = 0;
  sessionId = 0;
  composing = false;
  busy = false;
  error = '';
  private request = 0;
  private previewRequest = 0;
  constructor(private http:HttpClient) {}
  ngOnChanges() {
    const next = this.selectedClub || this.clubs[0]?.['id'] || 0;
    if (next !== this.clubId) {
      ++this.previewRequest; this.clubId = next; this.teamId = 0; this.preview = []; this.reset(); this.load();
    }
  }
  get clubTeams() {
    const branchIds = new Set(this.branches.filter(b => b['club'] === this.clubId).map(b => b['id']));
    return this.teams.filter(t => branchIds.has(t['branch']));
  }
  get clubCoaches() { return this.coaches.filter(c => c['club'] === this.clubId); }
  get availableSessions() { return this.sessions.filter(s => this.teamIds.includes(s['team'])); }
  reset() {
    this.kind = 'lesson'; this.title = ''; this.body = ''; this.mediaUrl = ''; this.coachId = 0;
    this.sessionId = 0; this.teamIds = []; this.composing = false; this.error = '';
  }
  load() {
    const n = ++this.request; this.posts = [];
    if (!this.clubId) return;
    this.http.get<Row[]>('/api/feed-posts/').subscribe({
      next: rows => { if (n === this.request) this.posts = rows.filter(p => p['club'] === this.clubId); },
      error: () => { if (n === this.request) this.error = 'دریافت مطالب انجام نشد.'; }
    });
  }
  chooseTeam(id:number, checked:boolean) {
    this.teamIds = checked ? Array.from(new Set([...this.teamIds, id])) : this.teamIds.filter(x => x !== id);
    if (!this.availableSessions.some(s => s['id'] === this.sessionId)) this.sessionId = 0;
  }
  save() {
    if (this.busy) return;
    if (!this.clubId || !this.coachId || !this.title.trim() || !this.teamIds.length || (!this.body.trim() && !this.mediaUrl.trim())) {
      this.error = 'عنوان، مربی، تیم و متن یا پیوند را تکمیل کنید.'; return;
    }
    this.busy = true; this.error = '';
    this.http.post<Row>('/api/feed-posts/', {kind:this.kind, club:this.clubId, coach:this.coachId, teams:this.teamIds,
      session:this.sessionId || null, title:this.title, body:this.body, media_url:this.mediaUrl}).subscribe({
      next: () => { this.busy = false; this.reset(); this.load(); },
      error: e => { this.busy = false; this.error = this.message(e); }
    });
  }
  publish(id:number) {
    if (this.busy) return;
    this.busy = true; this.error = '';
    this.http.post('/api/feed-posts/'+id+'/publish/',{}).subscribe({
      next: () => { this.busy = false; this.load(); if (this.teamId) this.previewTeam(this.teamId); },
      error: e => { this.busy = false; this.error = this.message(e); }
    });
  }
  previewTeam(id:number) {
    this.teamId = id; this.preview = [];
    const n = ++this.previewRequest;
    if (!id) return;
    this.http.get<Row[]>('/api/team-feed/',{params:{team:id}}).subscribe({
      next: rows => { if (n === this.previewRequest) this.preview = rows; },
      error: () => { if (n === this.previewRequest) this.error = 'دریافت فید تیم انجام نشد.'; }
    });
  }
  private message(e:any) {
    const data = e.error;
    return data && typeof data === 'object' ? Object.values(data).flat().join(' · ') : 'عملیات انجام نشد.';
  }
}
