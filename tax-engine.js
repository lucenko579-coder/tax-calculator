(function(root){
 'use strict';
 const currency = n => new Intl.NumberFormat('ru-RU',{maximumFractionDigits:0}).format(Math.round(n));
 const sum = xs => xs.reduce((a,b)=>a+b,0);
 const cents=n=>Math.round(n*100);
 const over=(n,limit)=>cents(n)>cents(limit);
 const injuryAUSN=(data,p)=>data.form==='ooo'||data.employees>0?p.ausnInjury:0;
 const directorMinimum=p=>p.year>=2026?p.payrollMrot*p.payrollStandard*12:0;
 // 17-ФЗ, ст. 9: помесячный налог, убыток и разница минимального налога.
 function ausnMonthly(months,data,p){
  let carry=0;
  const injury=injuryAUSN(data,p);
  return months.map((m,i)=>{
   const oldContribution=data.fixed>0?data.employeeContributions*m.fixed/data.fixed:0;
   const ownInjury=i===11?injury-Math.round(injury/12*100)/100*11:Math.round(injury/12*100)/100;
   const costs=m.variable+m.fixed-oldContribution+ownInjury;
   const signed=m.revenue-costs-carry,base=Math.max(0,signed);
   const regular=Math.round(base*p.ausnProfitRate),minimum=Math.round(m.revenue*p.ausnMinimum);
   const tax=Math.max(regular,minimum),difference=tax-regular,openingLoss=carry;
   carry=Math.max(0,-signed)+difference;
   return {month:i+1,revenue:m.revenue,costs,openingLoss,base,regular,minimum,tax,difference,closingLoss:carry};
  });
 }
 function osnoRolling(months,p){for(let i=0;i<10;i++){const value=sum(months.slice(i,i+3).map(m=>m.revenue));if(over(value,p.osnoQuarterLimit))return {month:i+1,value};}return null;}

 const derived = p => ({usnLimit:p.usnIncomeBase*p.deflator, reducedLimit:p.vatReducedBase*p.deflator, assetsLimit:p.assetsBase*p.deflator, osnoAnnual:p.osnoQuarterLimit*4});
 function progressive(base, brackets){let last=0,tax=0; for(const b of brackets){const top=b.limit===null?Infinity:b.limit; tax+=Math.max(0,Math.min(base,top)-last)*b.rate; if(base<=top)break; last=top;}return tax;}
 function payroll(salary,employees,injury,tariff,p,form='ip'){
  let total=0,cumulative=0;
  for(let month=0;month<12;month++){
   const low=tariff==='standard'?salary:Math.min(salary,p.payrollMrot*p.payrollMrotFactor);
   const within=Math.min(low,Math.max(0,p.payrollLimit-cumulative));
   const reduced=tariff==='msp'?p.payrollMsp:p.payrollManufacturing;
   total+=within*p.payrollStandard+(low-within)*p.payrollAbove+(salary-low)*reduced+salary*injury/100;
   cumulative+=salary;
  }
  // Один руководитель коммерческого ООО для полного года. Травматизм — с фактической зарплаты.
  const directorTopUp=form==='ooo'&&p.year>=2026?(employees>=1?Math.max(0,p.payrollMrot-salary):Math.max(0,p.payrollMrot-employees*salary))*p.payrollStandard*12:0;
  return total*employees+directorTopUp;
 }
 function vatDetailBreakdown(row,fmt){
  const sales=[],input=[];
  if(!row.vatMix||row.vat!=='standard')return {sales,input};
  const add=(target,label,rate,value)=>{if(Number.isFinite(value)&&Math.abs(value)>1e-8)target.push([label+' '+fmt(rate*100,2)+'\u00a0%',value]);};
  add(sales,'НДС с продаж по ставке',row.vatStandardRate,row.outputMain);add(sales,'НДС с продаж по ставке',row.vatGoodsRate,row.outputGoods);
  add(input,'Входящий НДС по ставке',row.vatStandardRate,row.inputMain);add(input,'Входящий НДС по ставке',row.vatGoodsRate,row.inputGoods);
  add(input,'Входящий НДС по ставке',row.vatInputLowRate,row.inputLow);add(input,'Входящий НДС по ставке',row.vatInputHighRate,row.inputHigh);
  return {sales,input};
 }
 function fixedNoBreakdown(row){
  const total=row.employeeContributions,injury=row.injuryContributions,other=Math.abs(row.fixedNo-total)<.000001?0:row.fixedNo-total;
  if(injury==null)return [['Взносы за работников без травматизма',null],['Взносы на травматизм',null],['Прочие постоянные расходы без НДС',other]];
  return [['Взносы за работников без травматизма',total-injury],['Взносы на травматизм',injury],['Прочие постоянные расходы без НДС',other]];
 }
  // Справочная детализация покупок: входной НДС и сумма вычета — разные показатели.
  function expenseVatRows(row,data,p,kind){
   const variable=kind==='variable', title=variable?'Переменные':'Постоянные';
   const gross=variable?data.variable*data.variableShare/100:(data.fixed-data.employeeContributions)*data.fixedShare/100;
   const mix=data.vatMix, prefix=variable?'variable':'fixed';
   const goods=mix?(mix[prefix+'Goods']||0):0,low=mix?(mix[prefix+'Low']||0):0,high=mix?(mix[prefix+'High']||0):0;
   const part=(amount,rate)=>amount*rate/(1+rate);
   const embedded=part(gross-goods-low-high,p.vatStandard)+part(goods,p.vatGoods)+part(low,p.vatInputLow??.05)+part(high,p.vatInputHigh??.07);
   const cost=variable?row.variableVat:row.fixedVat;
   const credit=Math.abs(gross-cost)<1e-8?0:gross-cost;
   return [[title+' расходы по покупкам с НДС: исходная сумма (справочно)',gross,'expense-info'],['В том числе входящий НДС в исходной сумме (справочно)',embedded,'expense-info'],['Из него НДС к вычету (справочно)',credit,'expense-info'],[title+' расходы по покупкам с НДС после вычета',cost]];
  }
 function bestSummary(rows,data,p){
  const available=rows.filter(r=>!r.reason),best=available.reduce((a,b)=>!a||b.profit>a.profit?b:a,null);
  if(!best)return null;
  const next=available.filter(r=>r!==best).reduce((a,b)=>!a||b.profit>a.profit?b:a,null);
  const employee=best.employeeContributions;
  return {best,next,margin:best.revenue?best.profit/best.revenue*100:null,advantage:next?best.profit-next.profit:null,contributions:employee+best.own,vat:best.vat==='zero'?null:best.outgoing-best.incoming};
 }
 function calc(data,p,mode='calendar') {
  const d=derived(p), gross=data.revenue, annual=data.monthly || [], out=[],mix=data.vatMix||null;
  const rows=[['usnD','УСН «Доходы»','zero'],['usnDR','УСН «Доходы − расходы»','zero'],['usnD','УСН «Доходы»','reduced'],['usnDR','УСН «Доходы − расходы»','reduced'],['usnD','УСН «Доходы»','standard'],['usnDR','УСН «Доходы − расходы»','standard'],['osno','ОСНО','zero'],['osno','ОСНО','standard'],['ausnD','АУСН «Доходы»','zero'],['ausnDR','АУСН «Доходы − расходы»','zero']];
  const months = annual.length===12 ? annual : Array.from({length:12},()=>({revenue:gross/12,variable:data.variable/12,fixed:data.fixed/12}));
  const rolling=osnoRolling(months,p);
  const directorUnconfirmed=data.form==='ooo'&&!data.directorException&&over(directorMinimum(p),data.employeeContributions);
  const monthlyAUSN=ausnMonthly(months,data,p);
  for(const [kind,name,vat] of rows){
   const usn=kind.startsWith('usn'), ausn=kind.startsWith('ausn'); let revenue=0, variableVat=0, variableNo=0, fixedVat=0, fixedNo=0, outgoing=0, incoming=0, cumulative=0, startVat=over(data.previousIncome,p.vatExemption), startHigh=over(data.previousIncome,p.vatReducedPreviousYear), firstVat=null, firstHigh=null,outputGoods=0,outputMain=0,inputGoods=0,inputMain=0,inputLow=0,inputHigh=0,zeroSales=0;
   if(mode==='legacy'){
    let net=gross;
    if(vat==='standard')net=gross/(1+p.vatStandard);
    if(vat==='reduced'){const threshold=d.reducedLimit*(1+p.vatLow);net=gross<=threshold?gross/(1+p.vatLow):d.reducedLimit+(gross-threshold)/(1+p.vatHigh);}
    revenue=net; outgoing=gross-net;
    variableVat=data.variable*data.variableShare/100/(vat==='standard'?1+p.vatStandard:1); variableNo=data.variable*(1-data.variableShare/100);
    const fixedGrossVat=(data.fixed-data.employeeContributions)*data.fixedShare/100;
    fixedVat=fixedGrossVat/(vat==='standard'?1+p.vatStandard:1);fixedNo=data.fixed-fixedGrossVat;
    incoming=vat==='standard'?(data.variable*data.variableShare/100-variableVat)+(fixedGrossVat-fixedVat):0;
   } else {
    for(let i=0;i<12;i++){
     const m=months[i]; let rate=0, credit=false;
     if(!usn && vat==='standard'){rate=p.vatStandard;credit=true;}
     if(usn && vat!=='zero' && startVat){rate=vat==='standard'?p.vatStandard:(startHigh?p.vatHigh:p.vatLow); credit=vat==='standard';if(firstVat===null)firstVat=i;if(rate===p.vatHigh&&firstHigh===null)firstHigh=i;}
     const salesGoods=mix&&gross>0?m.revenue*mix.salesGoods/gross:0;
     const salesZero=mix&&gross>0?m.revenue*mix.salesZero/gross:0;
     const salesMain=m.revenue-salesGoods-salesZero;
     const taxable=rate>0, goodsRate=credit?p.vatGoods:rate;
     const outMain=taxable?salesMain-salesMain/(1+rate):0;
     const outGoods=taxable?salesGoods-salesGoods/(1+goodsRate):0;
     const net=m.revenue-outMain-outGoods;
     revenue+=net;outgoing+=outMain+outGoods;outputMain+=outMain;outputGoods+=outGoods;if(taxable)zeroSales+=salesZero;cumulative+=net;
     const employeePart=data.fixed>0?data.employeeContributions*m.fixed/data.fixed:0;
     const vc=m.variable*data.variableShare/100,fc=(m.fixed-employeePart)*data.fixedShare/100;
     const variableGross=data.variable*data.variableShare/100,fixedGross=(data.fixed-data.employeeContributions)*data.fixedShare/100;
     const vgoods=mix&&variableGross>0?vc*mix.variableGoods/variableGross:0,fgoods=mix&&fixedGross>0?fc*mix.fixedGoods/fixedGross:0;
     const vl=mix&&variableGross>0?vc*(mix.variableLow||0)/variableGross:0, vh=mix&&variableGross>0?vc*(mix.variableHigh||0)/variableGross:0;
     const fl=mix&&fixedGross>0?fc*(mix.fixedLow||0)/fixedGross:0, fh=mix&&fixedGross>0?fc*(mix.fixedHigh||0)/fixedGross:0;
     const lowRate=p.vatInputLow??.05,highRate=p.vatInputHigh??.07;
     const goodsInput=credit?(vgoods+fgoods)*p.vatGoods/(1+p.vatGoods):0,lowInput=credit?(vl+fl)*lowRate/(1+lowRate):0,highInput=credit?(vh+fh)*highRate/(1+highRate):0,mainInput=credit?(vc-vgoods-vl-vh+fc-fgoods-fl-fh)*p.vatStandard/(1+p.vatStandard):0;
     const vnet=credit?(vc-vgoods-vl-vh)/(1+p.vatStandard)+vgoods/(1+p.vatGoods)+vl/(1+lowRate)+vh/(1+highRate):vc, fnet=credit?(fc-fgoods-fl-fh)/(1+p.vatStandard)+fgoods/(1+p.vatGoods)+fl/(1+lowRate)+fh/(1+highRate):fc;
     variableVat+=vnet; variableNo+=m.variable-vc;fixedVat+=fnet;fixedNo+=m.fixed-fc;incoming+=goodsInput+mainInput+lowInput+highInput;inputGoods+=goodsInput;inputMain+=mainInput;inputLow+=lowInput;inputHigh+=highInput;
     if(usn && over(cumulative,p.vatExemption))startVat=true;
     if(usn && over(cumulative,d.reducedLimit))startHigh=true;
    }
   }
   const grossProfit=revenue-variableVat-variableNo;
   if(ausn)fixedNo-=data.employeeContributions-injuryAUSN(data,p);
   const operating=grossProfit-fixedVat-fixedNo;
   const taxCosts=kind==='usnDR'&&data.usnCosts ? (vat==='standard'?data.usnCosts.credit:data.usnCosts.noCredit) : revenue-operating;
   let own=0;if(data.form==='ip'&&!ausn){const base=kind==='usnD'?revenue:kind==='usnDR'?Math.max(revenue-taxCosts,0):Math.max(operating,0);own=Math.min(p.ipTotalMax,p.ipFixed+Math.min(p.ipVariableMax,Math.max(0,base-p.ipThreshold)*p.ipRate));}
   let tax=0;
   if(kind==='usnD'){const hasPayments=Boolean(data.hasPayments||data.employees>0||data.employeeContributions>0);const raw=revenue*p.usnIncomeRate;const maxDeduction=raw*(data.form==='ip'&&!hasPayments?p.deductionWithoutEmployees:p.deductionWithEmployees);tax=Math.max(0,raw-Math.min(maxDeduction,(data.form==='ip'?own:0)+(data.form==='ip'&&!hasPayments?0:(data.deductibleEmployeeContributions??data.employeeContributions))));}
   if(kind==='usnDR')tax=Math.max(0,(revenue-taxCosts-own)*p.usnProfitRate,revenue*p.usnMinimum);
   if(kind==='osno')tax=data.form==='ip'?progressive(Math.max(0,operating-own),p.incomeTax):Math.max(0,operating*p.corporateRate);
   if(kind==='ausnD')tax=sum(months.map(m=>Math.round(m.revenue*p.ausnIncomeRate)));
   if(kind==='ausnDR')tax=sum(monthlyAUSN.map(m=>m.tax));
   const profit=Math.round(operating-own-Math.round(tax));
   let reason=''; const excess=(label,value,limit,unit='₽')=>`Недоступно: ${label} ${currency(value)}\u00a0${unit} выше лимита ${currency(limit)}\u00a0${unit}`;
   if(usn){
    if(data.form==='ooo'&&data.structure==='branch')reason='Недоступно: у ООО есть филиал';
    else if(over(revenue,d.usnLimit))reason=excess('доход',revenue,d.usnLimit);
    else if(mode==='legacy'&&vat==='zero'&&gross>p.vatExemption)reason=`Недоступно: выручка выше ${currency(p.vatExemption)} ₽`;
    else if(mode==='legacy'&&vat!=='zero'&&gross<=p.vatExemption)reason=`Недоступно: при выручке до ${currency(p.vatExemption)} ₽ освобождение от НДС обязательно`;
    else if(mode==='calendar'&&vat==='zero'&&(over(data.previousIncome,p.vatExemption) || over(sum(months.slice(0,11).map(m=>m.revenue)),p.vatExemption)))reason='Недоступно: обязанность платить НДС возникает в течение года или действует с начала года';
    else if(mode==='calendar'&&vat!=='zero'&&firstVat===null)reason='Недоступно: в расчётном году действует освобождение от НДС';
    else if(data.employees>p.usnEmployees)reason=excess('численность',data.employees,p.usnEmployees,'чел.');
    else if(over(data.assets,d.assetsLimit))reason=excess('балансовая стоимость ОС',data.assets,d.assetsLimit);
    else if(data.form==='ooo'&&data.ownership>p.ownershipLimit)reason=excess('доля участия юрлиц',data.ownership,p.ownershipLimit,'%');
    else if(data.usnAllowed===false)reason='Недоступно: деятельность или статус не допускают УСН';
    else if(vat==='standard'&&data.vatChoice==='reduced_only')reason='Недоступно: действует ограничение выбора общей ставки НДС';
    else if(vat==='reduced'&&data.vatChoice==='standard_only')reason='Вне сравнения: выбраны только общие ставки НДС';
   }
   if(ausn){if(data.form==='ooo'&&(data.structure==='branch'||data.structure==='subdivision'))reason='Недоступно: у ООО есть филиал или обособленное подразделение';else if(over(data.previousIncome,p.ausnIncomeLimit))reason=excess('доход предыдущего года',data.previousIncome,p.ausnIncomeLimit);else if(over(revenue,p.ausnIncomeLimit))reason=excess('доход',revenue,p.ausnIncomeLimit);else if(data.employees>p.ausnEmployees)reason=excess('численность',data.employees,p.ausnEmployees,'чел.');else if(data.form==='ooo'&&data.assets>p.ausnAssets)reason=excess('остаточная стоимость ОС',data.assets,p.ausnAssets);else if(data.form==='ooo'&&data.ownership>p.ownershipLimit)reason=excess('доля участия юрлиц',data.ownership,p.ownershipLimit,'%');else if(!data.ausnAllowed)reason='Недоступно: деятельность или регион не допускают АУСН';}
   if(kind==='osno'&&vat==='zero'&&rolling)reason=excess('выручка за три последовательных месяца (с месяца '+rolling.month+')',rolling.value,p.osnoQuarterLimit);
   else if(kind==='osno'&&vat==='zero'&&data.osnoConfirmed===false)reason='Вне сравнения: право на освобождение от НДС на весь год не подтверждено';
   if(!reason&&!ausn&&directorUnconfirmed)reason='Вне сравнения: проверьте взносы за руководителя ООО (минимальная база МРОТ) или подтвердите законное исключение';
   if(!reason&&mix&&mix.salesZero>0&&vat!=='zero'&&firstVat!==null&&usn&&!mix.zeroConfirmed)reason='Вне сравнения: подтвердите право на НДС 0%';
   if(!reason&&mix&&mix.salesZero>0&&vat==='reduced'&&usn&&!mix.zeroReducedConfirmed)reason='Вне сравнения: подтвердите право на НДС 0% при специальных ставках УСН';
   if(!reason&&mix&&mix.salesZero>0&&kind==='osno'&&vat==='standard'&&!mix.zeroConfirmed)reason='Вне сравнения: подтвердите право на НДС 0%';
   out.push({id:kind+'_'+vat,kind,name,vat,revenue,variableVat,variableNo,grossProfit,fixedVat,fixedNo,employeeContributions:ausn?injuryAUSN(data,p):data.employeeContributions,injuryContributions:ausn?injuryAUSN(data,p):(data.injuryContributions??(data.employeeContributions===0?0:null)),operating,own,tax,profit,outgoing,incoming,reason,firstVat,firstHigh,taxCosts:kind==='usnDR'?taxCosts:null,ausnMonthly:kind==='ausnDR'?monthlyAUSN:null,vatMix:!!mix,vatGoodsRate:p.vatGoods,vatStandardRate:p.vatStandard,vatInputLowRate:p.vatInputLow??.05,vatInputHighRate:p.vatInputHigh??.07,hasGoods:!!mix&&mix.salesGoods>0,hasZero:!!mix&&mix.salesZero>0,outputGoods,outputMain,inputGoods,inputMain,inputLow,inputHigh,zeroSales});
  }
  if(data.extra){
   const x=data.extra, base=out.find(r=>r.id==='osno_zero');
   const ownContribution=income=>Math.min(p.ipTotalMax,p.ipFixed+Math.min(p.ipVariableMax,Math.max(0,income-p.ipThreshold)*p.ipRate));
   function add(kind,name,vat,source,own,tax,reason,taxCosts){out.push({...source,id:kind+'_'+vat,kind,name,vat,own,tax,profit:Math.round(source.operating-own-Math.round(tax)),reason,firstVat:null,firstHigh:null,taxCosts});}
   if(x.npd.enabled){const n=x.npd,individual=gross*n.share/100,business=gross-individual,bonus=Math.min(n.bonus,p.npdBonusLimit,individual*p.npdBonusIndividuals+business*p.npdBonusBusiness),tax=Math.max(0,individual*p.npdIndividuals+business*p.npdBusiness-bonus);let reason=data.form!=='ip'?'Недоступно: НПД в модели только для ИП':!n.eligible?'Вне сравнения: подтвердите право на НПД':data.employees>0||data.employeeContributions>0?'Недоступно: НПД без работников и взносов за работников':over(gross,p.npdLimit)?'Недоступно: доход выше лимита НПД':'';add('npd','НПД','zero',base,0,tax,reason,null);}
   if(x.patent.enabled){const n=x.patent,own=ownContribution(n.potential),cap=n.cost*((data.hasPayments||data.employees>0||data.employeeContributions>0)?p.deductionWithEmployees:p.deductionWithoutEmployees),tax=Math.max(0,n.cost-Math.min(cap,n.credit));let reason=data.form!=='ip'?'Недоступно: патент только для ИП':!n.eligible?'Вне сравнения: подтвердите право на патент':data.employees>p.patentEmployees?'Недоступно: превышена численность для патента':over(gross,p.patentLimit)||over(data.previousIncome,p.patentLimit)?'Недоступно: превышен лимит дохода патента':'';add('patent','ПСН · Патент','zero',base,own,tax,reason,null);}
   if(x.farm.enabled){const n=x.farm,vat=n.vat==='standard'?'standard':'zero',source=out.find(r=>r.id==='osno_'+vat),own=data.form==='ip'?ownContribution(Math.max(0,source.revenue-n.costs)):0,tax=Math.max(0,source.revenue-n.costs-own)*n.rate/100;let reason=!n.eligible?'Вне сравнения: подтвердите право на ЕСХН':n.share<p.farmShareLimit?'Недоступно: доля профильного дохода ниже лимита':n.rate>(p.farmRateMax??.06)*100?'Недоступно: ставка ЕСХН выше установленного максимума':n.vat==='unconfirmed'?'Вне сравнения: подтвердите порядок НДС':vat==='zero'&&over(gross,p.farmVatExemption??60000000)?'Недоступно: освобождение ЕСХН от НДС на весь год невозможно при превышении лимита дохода':directorUnconfirmed?'Вне сравнения: проверьте взносы за руководителя ООО':vat==='standard'&&mix&&mix.salesZero>0&&!mix.zeroConfirmed?'Вне сравнения: подтвердите право на НДС 0%':'';add('farm','ЕСХН',vat,source,own,tax,reason,n.costs);}
  }
  return out;
 }
  root.TaxEngine={calc,derived,progressive,payroll,bestSummary,ausnMonthly,osnoRolling,directorMinimum,fixedNoBreakdown,vatDetailBreakdown,expenseVatRows};if(typeof module!=='undefined')module.exports=root.TaxEngine;
})(globalThis);
