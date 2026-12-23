const themes = {
  spring: { mist:'#fff5ec', hill:'#a2b7a0', far:'#c6c9b2', water:'#a3c3bd', wood:'#73525c', leaves:['#edb5ce','#f7d4e0','#fff1ee'], grass:'#97b09a', sun:'#fff4de', word:'春', english:'SPRING' },
  summer: { mist:'#edf5df', hill:'#6f9e89', far:'#a7c6af', water:'#81b7b6', wood:'#536e62', leaves:['#4f9075','#78af88','#a7c99d'], grass:'#68a58b', sun:'#fff2bc', word:'夏', english:'SUMMER' },
  autumn: { mist:'#fff0d9', hill:'#a99a72', far:'#c7b898', water:'#a8b8a0', wood:'#7c5a49', leaves:['#c87046','#dfa14d','#efc77a'], grass:'#b79d69', sun:'#ffe2a4', word:'秋', english:'AUTUMN' },
  winter: { mist:'#f5f9fd', hill:'#a7bbc9', far:'#c2d0da', water:'#b7d0df', wood:'#687886', leaves:['#eff5f8','#ffffff','#d8e6ef'], grass:'#c6d7df', sun:'#f9fcff', word:'冬', english:'WINTER' },
};
const point = n => Number(n.toFixed(1));
const petalPath = 'M0-13C6-22 20-13 17-2C14 8 2 15 0 18C-3 13-17 6-16-5C-16-16-4-21 0-13Z';
export function petalArtwork(fullFlower=false) {
  return `<svg viewBox="-28 -28 56 56" aria-hidden="true">${fullFlower ? [0,72,144,216,288].map(a=>`<path d="${petalPath}" transform="rotate(${a}) scale(.8)"/>`).join('')+'<circle r="3" class="flower-center"/>' : `<path d="${petalPath}"/>`}</svg>`;
}
function flower(x,y,size,color,rotation=0) {
  return `<g transform="translate(${point(x)} ${point(y)}) rotate(${rotation}) scale(${size})" fill="${color}">${[0,72,144,216,288].map(a=>`<ellipse cx="0" cy="-7.5" rx="4.5" ry="7" transform="rotate(${a})"/>`).join('')}<circle r="2.5" fill="#ddaa76"/></g>`;
}
function maple(x,y,size,color,rotation=0) {
  return `<g transform="translate(${point(x)} ${point(y)}) rotate(${rotation}) scale(${size})"><path d="M0-21L5-10L13-15L11-5L23-7L15 2L20 6L7 9L1 16L0 23L-1 16L-7 9L-20 6L-15 2L-23-7L-11-5L-13-15L-5-10Z" fill="${color}"/><path d="M0 18V-13M0 6L12-1M0 6L-12-1" stroke="#784c3b" stroke-opacity=".27" fill="none" stroke-width=".6"/></g>`;
}
function leaf(x,y,size,color,rotation=0) {
  return `<g transform="translate(${point(x)} ${point(y)}) rotate(${rotation}) scale(${size})"><path d="M0-22C22-10 24 10 0 24C-22 9-19-10 0-22Z" fill="${color}"/><path d="M0-15V20" stroke="#f8f2d0" stroke-opacity=".25" stroke-width="1"/></g>`;
}
function snowflake(x,y,size,opacity=.7) {
  return `<g transform="translate(${point(x)} ${point(y)}) scale(${size})" stroke="#fff" stroke-width="1.7" stroke-linecap="round" opacity="${opacity}">${[0,60,120].map(a=>`<path transform="rotate(${a})" d="M0-12V12M0-7L-4-10M0-7L4-10M0 7L-4 10M0 7L4 10"/>`).join('')}</g>`;
}
function pine(x,y,size,color,snow=false) {
  return `<g transform="translate(${x} ${y}) scale(${size})"><path d="M-3-10V-100H3V-10" fill="#667780"/><path d="M0-160L-35-105H-20L-52-60H-31L-66-12H66L31-60H52L20-105H35Z" fill="${color}"/>${snow?'<path d="M0-160L-26-119Q-4-124 8-116L28-116ZM-17-101L-42-69Q-10-78 7-67L39-69ZM-30-53L-56-21Q-15-34 1-20L54-22Z" fill="#f5f9fd"/>':''}</g>`;
}
export function seasonalArtwork(season, namespace='scene') {
  const t=themes[season] || themes.spring, id=`${namespace}-${season}`;
  let details='';
  const crown=[[1835,110],[1730,60],[1600,25],[1880,250],[1770,220],[1650,175],[1530,125],[1420,70],[1880,410],[1800,365],[1690,315],[1580,280],[1460,240],[1350,175],[1935,590],[1860,550],[1790,500],[1730,470],[1965,760],[1905,710]];
  if(season!=='winter') {
    for(let c=0;c<crown.length;c++) {
      const [cx,cy]=crown[c];
      for(let i=0;i<(season==='spring'?12:8);i++) {
        const angle=(i*2.399+c*.7), radius=14+(i*37+c*19)%79;
        const x=cx+Math.cos(angle)*radius,y=cy+Math.sin(angle)*radius;
        const color=t.leaves[(i+c)%3], rotation=(i*53+c*17)%360;
        details+=season==='spring'?flower(x,y,.62+(i%4)*.13,color,rotation):season==='autumn'?maple(x,y,.9+(i%4)*.17,color,rotation):leaf(x,y,1.05+(i%4)*.2,color,rotation);
      }
    }
    for(let i=0;i<28;i++) {
      const x=-35+i*19,y=28+Math.sin(i*.6)*31;
      details+=season==='spring'?flower(x,y,.8+(i%3)*.16,t.leaves[i%3],i*23):season==='autumn'?maple(x,y,.95,t.leaves[i%3],i*31):leaf(x,y,1.1,t.leaves[i%3],i*33);
    }
  } else {
    details+='<g fill="none" stroke="#fbfdff" stroke-linecap="round"><path d="M1910 980C1850 790 1835 570 1780 340C1750 200 1660 87 1590-20" stroke-width="12"/><path d="M1820 530C1720 410 1570 350 1390 255M1778 330C1670 250 1530 190 1360 120M1860 700C1770 600 1680 560 1550 540" stroke-width="8"/><path d="M-30 5C100 40 260 0 470-70" stroke-width="10"/></g>';
    for(let i=0;i<38;i++)details+=snowflake(70+(i*149)%1800,70+(i*131)%880,.35+(i%4)*.14,.35+(i%3)*.16);
    for(let i=0;i<10;i++)details+=pine(1390+i*70,1015-(i%3)*8,.65+(i%3)*.2,i%2?'#7f9eae':'#91aebb',true);
  }
  let ground='';
  if(season==='spring'){
    for(let i=0;i<35;i++)ground+=flower(50+(i*173)%1820,1000+(i*43)%90,.45+(i%3)*.12,t.leaves[i%3],i*31);
    for(let i=0;i<18;i++)ground+=`<path d="M${70+i*100} 1080q${-25+i%4*15}-70 18-116" stroke="${t.grass}" stroke-opacity=".4" stroke-width="2" fill="none"/>`;
  }
  if(season==='summer'){
    for(let i=0;i<20;i++){const x=1450+(i*67)%480,y=935+(i*53)%130;ground+=`<ellipse cx="${x}" cy="${y}" rx="${23+i%3*10}" ry="${7+i%3*3}" fill="${t.leaves[i%3]}" opacity=".6"/>`;if(i%3===0)ground+=flower(x,y-10,.85,'#fff7e6',i*9);}
    for(let i=0;i<21;i++)ground+=`<circle cx="${90+(i*131)%1770}" cy="${720+(i*43)%295}" r="${2+i%3}" fill="#fff2ac" opacity=".65"/>`;
  }
  if(season==='autumn')for(let i=0;i<38;i++)ground+=maple(40+(i*167)%1870,1010+(i*29)%90,.38+(i%4)*.12,t.leaves[i%3],i*33);
  if(season==='winter')ground+='<path d="M0 1007Q260 940 610 1015T1240 1024Q1560 960 1920 1010V1080H0Z" fill="#f4f8fc"/><path d="M0 1060Q350 991 720 1060T1450 1050Q1710 1010 1920 1040" fill="none" stroke="#d7e4ef" stroke-width="2"/>';
  const branch=`<g fill="none" stroke="${t.wood}" stroke-linecap="round" stroke-linejoin="round"><path d="M1960 1120C1870 900 1870 680 1820 490C1800 280 1710 90 1570-40" stroke-width="25"/><path d="M1835 560C1730 440 1560 350 1350 200M1790 350C1660 240 1540 190 1370 90M1880 760C1760 630 1670 580 1540 560" stroke-width="11"/><path d="M1690 380L1640 205L1510 100M1560 325L1490 200L1390 125M1750 260L1760 120L1720 40M1790 500L1870 360L1885 230M1745 610L1720 475L1660 390M1860 700L1950 560M-45 22Q170 42 480-90M150 24L85-30M295-12L230-70" stroke-width="5"/></g>`;
  return `<svg class="season-art" viewBox="0 0 1920 1080" aria-hidden="true"><defs><linearGradient id="${id}-mist" x2="0" y2="1"><stop stop-color="${t.mist}" stop-opacity=".15"/><stop offset="1" stop-color="${t.mist}" stop-opacity=".88"/></linearGradient><linearGradient id="${id}-water" x2="0" y2="1"><stop stop-color="${t.water}" stop-opacity=".45"/><stop offset="1" stop-color="${t.mist}" stop-opacity=".7"/></linearGradient></defs><rect width="1920" height="1080" fill="url(#${id}-mist)"/><circle cx="1540" cy="240" r="${season==='winter'?98:127}" fill="${t.sun}" opacity=".72"/><circle cx="1540" cy="240" r="150" fill="none" stroke="${t.sun}" opacity=".18" stroke-width="24"/><path d="M-100 850L160 640L360 785L660 540L945 780L1150 650L1430 820L1720 610L2020 810V1080H-100Z" fill="${t.far}" opacity=".4"/><path d="M-100 930Q200 740 450 880T910 900Q1190 710 1510 890T2030 890V1080H-100Z" fill="${t.hill}" opacity=".34"/><path d="M-100 990Q480 890 960 970T2020 960V1080H-100Z" fill="url(#${id}-water)"/><g stroke="${t.mist}" stroke-width="2" opacity=".55"><path d="M60 1000H450M900 995H1370M520 1035H1040M1390 1030H1820"/></g>${branch}${details}${ground}<text x="1692" y="825" text-anchor="middle" fill="${t.wood}" opacity=".16" font-family="Noto Serif TC,Microsoft JhengHei,serif" font-size="130">${t.word}</text><text x="1692" y="872" text-anchor="middle" fill="${t.wood}" opacity=".4" font-family="Georgia,serif" font-size="14" letter-spacing="7">${t.english}</text><rect x="34" y="34" width="1852" height="1012" rx="2" fill="none" stroke="${t.wood}" opacity=".18"/></svg>`;
}
