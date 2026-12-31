import {monthDays,PersianDateComponent} from './persian-date.component';
describe('Persian date',()=>{
 it('handles leap days and Saturday alignment',()=>{
  expect(monthDays(1403,12).filter(Boolean).length).toBe(30);
  expect(monthDays(1404,12).filter(Boolean).length).toBe(29);
  expect(monthDays(1405,1)[0]).toBe('2026-03-21');
 });
 it('keeps Tehran wall time and converts the screenshot date',()=>{
  const picker=new PersianDateComponent();
  picker.timed=true;picker.writeValue('2026-12-31T12:30');picker.start();
  expect(picker.label).toBe('۱۰ دی ۱۴۰۵ · ۱۲:۳۰');
  expect(picker.days.filter(Boolean)[9]).toBe('2026-12-31');
 });
});
