(function(root){
 'use strict';
 const palette=['#9c6a3a','#c49360','#8f826b','#ad7e71','#7c8794','#b5986a','#b28a90','#7b7789','#a38e7c','#9b7d64'];
 const winner='#769fa6';
 root.TaxChartColors=Object.freeze({winner,forBar:(index,isBest)=>isBest?winner:palette[index%palette.length]});
})(globalThis);
