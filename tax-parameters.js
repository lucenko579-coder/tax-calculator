/* Редактируется специалистом: параметры модели 2026 года. Числа задаются долями: 0.06 = 6%. */
globalThis.TAX_PARAMETERS = {
 year: 2026, deflator: 1.09, usnIncomeBase: 450000000, vatReducedBase: 250000000,
 vatReducedPreviousYear: 250000000, assetsBase: 200000000, vatExemption: 20000000,
 osnoQuarterLimit: 2000000, ausnIncomeLimit: 60000000, usnEmployees: 130,
 ausnEmployees: 5, ausnAssets: 150000000, ownershipLimit: 25,
 usnIncomeRate: .06, usnProfitRate: .15, usnMinimum: .01,
 ausnIncomeRate: .08, ausnProfitRate: .20, ausnMinimum: .03,
 corporateRate: .25, vatLow: .05, vatHigh: .07, vatStandard: .22, vatGoods: .10, vatInputLow: .05, vatInputHigh: .07,
 ipFixed: 57390, ipThreshold: 300000, ipRate: .01, ipVariableMax: 321818,
 ipTotalMax: 379208, ausnInjury: 2959, deductionWithEmployees: .5,
 deductionWithoutEmployees: 1,
 npdLimit: 2400000, npdIndividuals: .04, npdBusiness: .06, npdBonusIndividuals: .01, npdBonusBusiness: .02, npdBonusLimit: 10000,
 patentLimit: 20000000, patentEmployees: 15, farmShareLimit: 70, farmVatExemption: 60000000, farmRateMax: .06,
 payrollStandard: .30, payrollAbove: .151, payrollLimit: 2979000,
 payrollMrot: 27093, payrollMrotFactor: 1.5, payrollMsp: .15, payrollManufacturing: .076,
 incomeTax: [{limit:2400000,rate:.13},{limit:5000000,rate:.15},{limit:20000000,rate:.18},{limit:50000000,rate:.20},{limit:null,rate:.22}]
};
