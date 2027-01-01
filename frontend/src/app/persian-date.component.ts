import {Component,Input,forwardRef} from '@angular/core';
import {ControlValueAccessor,FormsModule,NG_VALUE_ACCESSOR} from '@angular/forms';

const calendar=new Intl.DateTimeFormat('en-US-u-ca-persian',{year:'numeric',month:'numeric',day:'numeric',timeZone:'UTC'});
const day=86400000;
function parts(ms:number){
 const fields=calendar.formatToParts(ms);
 return ['year','month','day'].map(key=>Number(fields.find(f=>f.type===key)?.value));
}
export function monthDays(year:number,month:number){
 // Search by civil date at UTC noon, including the variable length of Esfand.
 let ms=Date.UTC(year+621,2,18,12)+((month-1)*30)*day;
 for(let i=0;i<15;i++,ms+=day){
  const [y,m,d]=parts(ms);
  if(y===year&&m===month&&d===1)break;
 }
 const list:string[]=Array((new Date(ms).getUTCDay()+1)%7).fill('');
 while(parts(ms)[1]===month){list.push(new Date(ms).toISOString().slice(0,10));ms+=day}
 return list;
}
@Component({selector:'fa-date',standalone:true,imports:[FormsModule],
 providers:[{provide:NG_VALUE_ACCESSOR,useExisting:forwardRef(()=>PersianDateComponent),multi:true}],
 styles:[`
 :host{display:block;width:100%}button,select{font:inherit;border:0;border-radius:9px;padding:7px;cursor:pointer;background:#eef2ff;color:#243670}
 .pick{width:100%;text-align:right;background:white;border:1px solid #d6deed;min-height:42px}
 dialog{width:min(345px,94vw);margin:auto;padding:16px;border:0;border-radius:20px;color:#192951;box-sizing:border-box}
 dialog::backdrop{background:#121c3866}section{display:flex;align-items:center;gap:5px;margin:6px 0}
 .week{display:grid;grid-template-columns:repeat(7,1fr);text-align:center;gap:3px;margin:14px 0}
 .week button{background:#f6f8fc;padding:8px 0}.week button:hover:not(.active){background:#dbeafe;color:#18345e}.week button{text-align:center;justify-content:center}.week .active,.ok{background:#394dde;color:white}
 button:disabled{opacity:.35}select{width:auto;min-width:0;flex:1}.ok{flex:1}
 `],template:`
 <button type="button" class="pick" [disabled]="disabled" (click)="start();box.showModal()">{{label}}</button>
 <dialog #box dir="rtl" aria-label="تقویم شمسی" (close)="touch()">
 <section>
 <button type="button" aria-label="ماه قبل" (click)="shift(-1)">→</button>
 <select aria-label="ماه" [(ngModel)]="month" (ngModelChange)="refresh()">@for(m of months;track m){<option [ngValue]="$index+1">{{m}}</option>}</select>
 <select aria-label="سال" [(ngModel)]="year" (ngModelChange)="refresh()">@for(y of years;track y){<option [ngValue]="y">{{fa(y)}}</option>}</select>
 <button type="button" aria-label="ماه بعد" (click)="shift(1)">←</button></section>
 <div class="week">@for(w of ['ش','ی','د','س','چ','پ','ج'];track w){<span>{{w}}</span>}
 @for(v of days;track $index){@if(v){<button type="button" [disabled]="v<min" [class.active]="v===selected" (click)="selected=v">{{fa($index-offset+1)}}</button>}@else{<span></span>}}</div>
 @if(timed){<section>ساعت تهران
 <select aria-label="ساعت" [(ngModel)]="hour">@for(h of numbers.slice(0,24);track h){<option [ngValue]="h">{{fa(+h)}}</option>}</select>
 دقیقه<select aria-label="دقیقه" [(ngModel)]="minute">@for(m of numbers;track m){<option [ngValue]="m">{{fa(+m)}}</option>}</select></section>}
 <section><button type="button" (click)="start(true)">امروز</button><button type="button" (click)="commit('');box.close()">پاک کردن</button>
 <button type="button" (click)="box.close()">لغو</button><button type="button" class="ok" [disabled]="!selected||selected<min" (click)="commit(selected+(timed?'T'+hour+':'+minute:''));box.close()">تأیید</button></section>
 </dialog>`})
export class PersianDateComponent implements ControlValueAccessor{
 @Input() timed=false;
 @Input() min='';
 months='فروردین اردیبهشت خرداد تیر مرداد شهریور مهر آبان آذر دی بهمن اسفند'.split(' ');
 years=Array.from({length:161},(_,i)=>1300+i);
 numbers=Array.from({length:60},(_,i)=>String(i).padStart(2,'0'));
 value='';selected='';hour='16';minute='00';year=0;month=0;days:string[]=[];offset=0;disabled=false;
 fa=(v:number)=>v.toLocaleString('fa-IR',{useGrouping:false});
 get label(){
  if(!this.value)return 'انتخاب تاریخ شمسی';
  const [y,m,d]=parts(Date.parse(this.value.slice(0,10)+'T12:00Z'));
  return this.fa(d)+' '+this.months[m-1]+' '+this.fa(y)+(this.timed?' · '+this.value.slice(11,16).replace(/\d/g,c=>this.fa(+c)):'');
 }
 start(today=false){
  this.selected=(!today&&this.value.slice(0,10))||new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tehran'}).format(new Date());
  this.hour=this.value.slice(11,13)||'16';this.minute=this.value.slice(14,16)||'00';
  [this.year,this.month]=parts(Date.parse(this.selected+'T12:00Z'));this.refresh();
 }
 shift(n:number){
  const pos=this.year*12+this.month-1+n;
  if(pos<1300*12||pos>=1461*12)return;
  this.year=Math.floor(pos/12);this.month=pos%12+1;this.refresh();
 }
 refresh(){
  this.days=monthDays(this.year,this.month);this.offset=this.days.findIndex(Boolean);
  if(!this.days.includes(this.selected))this.selected='';
 }
 change=(v:string)=>{};touch=()=>{};
 writeValue(v:string){this.value=v||''}
 registerOnChange(fn:(v:string)=>void){this.change=fn}
 registerOnTouched(fn:()=>void){this.touch=fn}
 setDisabledState(v:boolean){this.disabled=v}
 commit(v:string){this.value=v;this.change(v)}
}
