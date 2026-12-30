import { Component, Input, OnChanges } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Report, ReportDetailComponent } from './report-detail.component';

@Component({
  selector:'app-family-preview', standalone:true, imports:[FormsModule,ReportDetailComponent],
  templateUrl:'./family-preview.component.html', styleUrl:'./family-preview.component.css'
})
export class FamilyPreviewComponent implements OnChanges {
  private dates = new Intl.DateTimeFormat('fa-IR', {dateStyle:'medium', timeZone:'UTC'});
  date(day:string) { return this.dates.format(new Date(day + 'T12:00:00Z')); }
  @Input() players: Record<string, any>[] = [];
  playerId = 0;
  reports: Report[] = [];
  selected: Report | null = null;
  error = '';
  loading = false;
  private request = 0;
  constructor(private http:HttpClient) {}
  ngOnChanges() {
    if (!this.players.some(p => p['id'] === this.playerId)) {
      this.playerId = 0; this.reports = []; this.selected = null; this.request++; this.loading = false;
    }
  }
  choose(id:number) {
    this.playerId = id; this.reports = []; this.selected = null; this.error = '';
    const request = ++this.request;
    if (!id) { this.loading = false; return; }
    this.loading = true;
    this.http.get<Report[]>('/api/family-reports/', {params:{player:id}}).subscribe({
      next: rows => { if (request === this.request) { this.reports = rows; this.loading = false; } },
      error: () => { if (request === this.request) { this.error = 'دریافت گزارش‌ها انجام نشد.'; this.loading = false; } }
    });
  }
}
