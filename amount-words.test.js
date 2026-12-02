"use strict";
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('script.js', 'utf8');
function fixture() {
  const elements = {};
  const el = (id) => elements[id] ||= {value:'',textContent:'',hidden:false};
  const makeRow = (quantity, price) => {
    const fields = {'.quantity':{value:quantity},'.price':{value:price},'.name':{value:'Материал'},'.unit':{value:'шт'},'.line-total':{textContent:''}};
    return {querySelector:selector=>fields[selector]};
  };
  const rows = [makeRow('2','15000'),makeRow('1','8000')];
  const context = { document:{querySelector:el,getElementById:id=>el('#'+id),querySelectorAll:()=>[]}, items:{rows},discountInput:el('#discount'),vatInput:el('#vat'),currencyInput:el('#currency'),estimateDate:el('#estimate-date') };
  el('#currency').value='₸';
  vm.createContext(context);
  vm.runInContext(source.slice(source.indexOf('function numberValue('),source.indexOf('function addItem(')),context);
  vm.runInContext(source.slice(source.indexOf('function shareText('),source.indexOf('document.querySelector("#copy-whatsapp")')),context);
  vm.runInContext(source.slice(source.indexOf('function preparePrint('),source.indexOf('window.addEventListener("beforeprint"')),context);
  return {el,rows,run:code=>vm.runInContext(code,context)};
}
test('все примеры из REQUIREMENTS.md',()=>{
  const app=fixture();
  for(const [amount,words] of [[38000,'Тридцать восемь тысяч тенге'],[37620,'Тридцать семь тысяч шестьсот двадцать тенге'],[1000,'Одна тысяча тенге'],[2000,'Две тысячи тенге'],[21500,'Двадцать одна тысяча пятьсот тенге'],[1250000,'Один миллион двести пятьдесят тысяч тенге']]) {
    assert.equal(app.run(`amountInWords(${amount}, "₸")`),words);
  }
});
test('склонения, границы диапазона и неверные значения',()=>{
  const app=fixture();
  for(const [amount,words] of [[1,'Один тенге'],[2,'Два тенге'],[11000,'Одиннадцать тысяч тенге'],[12000,'Двенадцать тысяч тенге'],[22000,'Двадцать две тысячи тенге'],[21000000,'Двадцать один миллион тенге'],[22000000,'Двадцать два миллиона тенге'],[11000000,'Одиннадцать миллионов тенге'],[999999999,'Девятьсот девяносто девять миллионов девятьсот девяносто девять тысяч девятьсот девяносто девять тенге']]) {
    assert.equal(app.run(`amountInWords(${amount}, "₸")`),words);
  }
  for(const value of ['0','-1','1000000000','NaN','Infinity','1.5','undefined'])assert.equal(app.run(`amountInWords(${value}, "₸")`),'');
  for(const currency of ['₽','$','€'])assert.equal(app.run(`amountInWords(38000, ${JSON.stringify(currency)})`),'');
});
test('итоги, мгновенное обновление, WhatsApp и подготовка печати',()=>{
  const app=fixture();app.run('update()');
  assert.equal(app.el('#total').textContent,'38 000 ₸');
  assert.equal(app.el('#amount-words').hidden,false);
  assert.equal(app.el('#amount-words').textContent,'Сумма прописью: Тридцать восемь тысяч тенге');
  app.el('#discount').value='10';app.el('#vat').value='10';app.run('update()');
  assert.equal(app.el('#total').textContent,'37 620 ₸');
  const expected='Сумма прописью: Тридцать семь тысяч шестьсот двадцать тенге';
  assert.equal(app.el('#amount-words').textContent,expected);
  const lines=app.run('shareText()').split('\n');
  assert.equal(lines[lines.findIndex(s=>s.startsWith('Итого к оплате:'))+1],expected);
  app.run('preparePrint()');assert.equal(app.el('#amount-words').textContent,expected);assert.equal(app.el('#amount-words').hidden,false);
  app.el('#currency').value='$';app.run('update()');assert.equal(app.el('#amount-words').hidden,true);assert(!app.run('shareText()').includes('Сумма прописью:'));
  app.el('#currency').value='₸';app.rows.forEach(row=>row.querySelector('.price').value='');app.run('update()');assert.equal(app.el('#total').textContent,'0 ₸');assert.equal(app.el('#amount-words').hidden,true);
  app.rows[0].querySelector('.price').value='1000000000';app.run('update()');assert.equal(app.el('#amount-words').hidden,true);
});

test('полный запуск script.js: восстановленный черновик и событие ввода',()=>{
  const elements={};
  const el=(id)=>elements[id] ||= {value:'',textContent:'',hidden:true,dataset:{},events:{},setAttribute(){},addEventListener(k,f){this.events[k]=f;},focus(){}};
  const items=el('#items');items.rows=[];
  items.replaceChildren=()=>{items.rows=[];};
  items.append=()=>{
    const fields={};
    const row={querySelector:s=>fields[s] ||= {value:s==='.quantity'?'1':s==='.unit'?'шт':'',textContent:'',focus(){}}};
    items.rows.push(row);items.lastElementChild=row;
  };
  el('#item-template').content={cloneNode(){return {};}};
  el('#materials').append=()=>{};
  el('#currency').value='₸';
  const draft={fields:{'estimate-number':'1','estimate-date':'2026-11-23',supplier:'Магазин',client:'Клиент',comment:'Оплата','discount':'0','vat':'0','currency':'₸'},positions:[{name:'Краска',quantity:'1',price:'15000',unit:'ведро'}]};
  const context={document:{documentElement:el('root'),querySelector:el,getElementById:id=>el('#'+id),querySelectorAll:()=>[],createElement:()=>({})},window:{addEventListener(){}},localStorage:{getItem:k=>k==='smeta-draft-v1'?JSON.stringify(draft):null,setItem(){}},setTimeout,clearTimeout};
  vm.createContext(context);vm.runInContext(source,context);
  assert.equal(el('#total').textContent,'15 000 ₸');
  assert.equal(el('#amount-words').textContent,'Сумма прописью: Пятнадцать тысяч тенге');
  assert.equal(el('#amount-words').hidden,false);
  items.rows[0].querySelector('.quantity').value='2';
  items.events.input({target:{matches:()=>false}});
  assert.equal(el('#total').textContent,'30 000 ₸');
  assert.equal(el('#amount-words').textContent,'Сумма прописью: Тридцать тысяч тенге');
  el('#currency').value='$';el('#currency').events.change();assert.equal(el('#amount-words').hidden,true);
});
