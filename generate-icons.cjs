const fs = require('node:fs');
const zlib = require('node:zlib');
const path = require('node:path');
const crc = bytes => {let n=0xffffffff;for(const b of bytes){n^=b;for(let k=0;k<8;k++)n=(n>>>1)^((n&1)?0xedb88320:0);}return (n^0xffffffff)>>>0;};
function chunk(type,bytes){const t=Buffer.from(type),size=Buffer.alloc(4),sum=Buffer.alloc(4);size.writeUInt32BE(bytes.length);sum.writeUInt32BE(crc(Buffer.concat([t,bytes])));return Buffer.concat([size,t,bytes,sum]);}
function distance(x,y,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy)));return Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy);}
const points=[[66,43],[126,43],[126,152],[96,132],[66,152],[66,43]];
for(const size of [180,192,512]){
 const raw=Buffer.alloc((size*4+1)*size);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const X=(x+.5)*192/size,Y=(y+.5)*192/size;
  let d=Infinity;for(let i=1;i<points.length;i++)d=Math.min(d,distance(X,Y,points[i-1],points[i]));
  const star=Math.abs(X-137)/14+Math.abs(Y-53)/14;
  const c=d<4.5?[255,248,239]:star<1?[223,201,239]:[81,67,116];
  const j=y*(size*4+1)+1+x*4;raw[j]=c[0];raw[j+1]=c[1];raw[j+2]=c[2];raw[j+3]=255;
 }
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(size,0);ihdr.writeUInt32BE(size,4);ihdr[8]=8;ihdr[9]=6;
 fs.writeFileSync(path.join(__dirname,'icon-'+size+'.png'),Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]));
}
