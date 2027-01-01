import {Component} from '@angular/core';

@Component({
  standalone:true, selector:'button[fy]', template:'<ng-content/>',
  styles:[`
    button:host[fy]{display:inline-flex;align-items:center;justify-content:center;gap:7px;
      border-radius:10px;border:1px solid transparent;min-height:42px;margin:0;padding:8px 15px;
      font:inherit;font-size:13px;font-weight:650;line-height:1.65;cursor:pointer;color:#213761;background:#edf1fa}
    button:host[fy=primary]{background:#283fae;color:white}
    button:host[fy=money]{background:#d9f6eb;color:#005541}
    button:host[fy=danger]{background:#ffe8ec;color:#962137}
    button:host[fy]:enabled:hover{border-color:currentColor;filter:brightness(.95)}
    button:host[fy]:disabled{cursor:default;opacity:.55}
  `]
})
export class FyButton {}
