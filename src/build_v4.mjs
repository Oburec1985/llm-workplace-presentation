import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';

// Use an installed runtime; no bundled dependencies or machine-specific junctions.
const runtimeModules=process.env.RUNTIME_NODE_MODULES || path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules');
const require=createRequire(import.meta.url);
let artifactEntry;
try { artifactEntry=require.resolve('@oai/artifact-tool'); }
catch { artifactEntry=require.resolve('@oai/artifact-tool',{paths:[path.dirname(runtimeModules)]}); }
const {Presentation, PresentationFile}=await import(pathToFileURL(artifactEntry).href);

// Resolve the installed helpers by availability, not by an obsolete plugin version.
const root = path.resolve(import.meta.dirname, '..');
const build = path.join(root, '.build-v4');
const output = path.join(root, 'output');
const pluginRoot = path.join(os.homedir(), '.codex/plugins/cache/openai-primary-runtime/presentations');
async function findSkill() {
  if (process.env.PRESENTATIONS_SKILL_DIR) return process.env.PRESENTATIONS_SKILL_DIR;
  const dirs = (await fs.readdir(pluginRoot, {withFileTypes:true})).filter(d=>d.isDirectory()).map(d=>d.name).sort((a,b)=>b.localeCompare(a,undefined,{numeric:true}));
  for (const dir of dirs) {
    const candidate=path.join(pluginRoot,dir,'skills/presentations');
    try { await fs.access(path.join(candidate,'container_tools/artifact_tool_utils.mjs')); return candidate; } catch {}
  }
  throw new Error('Presentation helpers missing. Set PRESENTATIONS_SKILL_DIR.');
}
const skill = await findSkill();
const python = process.env.PRESENTATIONS_PYTHON || path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe');
process.env.RUNTIME_NODE_MODULES ??= path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules');
process.env.RUNTIME_NODE ??= process.execPath;
process.env.RUNTIME_PYTHON ??= python;
const {resolvePresentationFont,makeSpeakerNotesParagraphs,finalizePresentation} = await import(pathToFileURL(path.join(skill,'container_tools/artifact_tool_utils.mjs')).href);
const {defineLayoutSlot,fillLayoutSlot,addSlideNumber} = await import(pathToFileURL(path.join(skill,'container_tools/native_layout_slots.mjs')).href);
await fs.mkdir(build,{recursive:true});
await fs.mkdir(output,{recursive:true});
const copy = JSON.parse(await fs.readFile(path.join(root,'src/content_v4.json'),'utf8'));
const FONT = resolvePresentationFont({preferredFonts:['Arial']});
const C={ink:'#172033',paper:'#F7F6F2',white:'#FFFFFF',blue:'#3568D4',cyan:'#268D9B',coral:'#C85D42',gold:'#A87216',green:'#287457',muted:'#5C687B',line:'#CED4DD',paleBlue:'#E8EEF9',paleCyan:'#E5F3F4',paleCoral:'#F8E9E4',light:'#CDD5E3'};
const deck=Presentation.create({slideSize:{width:1280,height:720}});
const NONE={style:'solid',fill:'none',width:0};
let serial=0;
function box(scope,x,y,w,h,fill=C.white,stroke='none',radius=0,name='Surface') {
  return scope.shapes.add({name:name+' '+(++serial),geometry:'rect',position:{left:x,top:y,width:w,height:h},fill,line:{style:'solid',fill:stroke,width:stroke==='none'?0:1.5},...(radius?{borderRadius:radius}:{})});
}
function text(scope,t,x,y,w,h,size=20,color=C.ink,bold=false,role='Body',options={}) {
  const b=scope.shapes.add({name:role+' '+(++serial),geometry:'textbox',position:{left:x,top:y,width:w,height:h},fill:'none',line:NONE});
  b.text=t;
  b.text.style={typeface:FONT,fontSize:`${size}pt`,color,bold,verticalAlignment:'top',alignment:'left',autoFit:'none',insets:0,...options};
  return b;
}
function line(s,x1,y1,x2,y2,color=C.line,width=2) {
  return s.shapes.add({name:'Rule '+(++serial),geometry:'line',position:{left:Math.min(x1,x2),top:Math.min(y1,y2),width:Math.abs(x2-x1),height:Math.abs(y2-y1),verticalFlip:(x2-x1)*(y2-y1)<0},fill:'none',line:{style:'solid',fill:color,width}});
}
function arrow(s,x1,y1,x2,y2,color=C.blue) {
  return s.shapes.add({name:'Flow arrow '+(++serial),geometry:'connector',kind:'straight',position:{left:Math.min(x1,x2),top:Math.min(y1,y2),width:Math.abs(x2-x1),height:Math.abs(y2-y1)},line:{style:'solid',fill:color,width:2.4},...(x2<x1||y2<y1?{head:{type:'triangle',width:'sm',length:'sm'}}:{tail:{type:'triangle',width:'sm',length:'sm'}})});
}
function pathShape(s,cmd,x,y,size,color,width=2.7,fill='none',name='Icon') {
  return s.shapes.add({name:name+' '+(++serial),geometry:'custom',position:{left:x,top:y,width:size,height:size},fill,line:{style:'solid',fill:color,width},customPaths:[{width:24,height:24,commands:cmd}]});
}
const M=(x,y)=>({moveTo:{x,y}}), L=(x,y)=>({lineTo:{x,y}}), B=(x1,y1,x2,y2,x,y)=>({cubicBezTo:{x1,y1,x2,y2,x,y}});
function circle(cx,cy,r){const k=.55228475*r;return [M(cx+r,cy),B(cx+r,cy+k,cx+k,cy+r,cx,cy+r),B(cx-k,cy+r,cx-r,cy+k,cx-r,cy),B(cx-r,cy-k,cx-k,cy-r,cx,cy-r),B(cx+k,cy-r,cx+r,cy-k,cx+r,cy)];}
const ICONS={
  search:[...circle(10,10,6),M(14.5,14.5),L(21,21)],
  check:[M(5,12),L(10,17),L(20,6)],
  target:[...circle(12,12,9),...circle(12,12,4),M(12,12),L(21,3)],
  document:[M(5,2),L(15,2),L(20,7),L(20,22),L(5,22),L(5,2),M(15,2),L(15,7),L(20,7),M(8,11),L(16,11),M(8,15),L(16,15),M(8,19),L(13,19)],
  clipboard:[M(8,4),L(4,4),L(4,22),L(20,22),L(20,4),L(16,4),M(8,2),L(16,2),L(16,6),L(8,6),L(8,2),M(8,14),L(11,17),L(17,10)],
  folder:[M(2,6),L(9,6),L(11,9),L(22,9),L(22,21),L(2,21),L(2,6)],
  code:[M(8,6),L(2,12),L(8,18),M(16,6),L(22,12),L(16,18),M(14,3),L(10,21)],
  book:[M(12,5),B(8,2,4,2,2,3),L(2,20),B(6,19,9,20,12,22),B(15,20,18,19,22,20),L(22,3),B(19,2,15,2,12,5),L(12,22)],
  route:[...circle(5,4,2),...circle(19,4,2),...circle(12,21,2),M(5,6),L(5,11),L(19,11),L(19,6),M(12,11),L(12,19)],
  sliders:[M(2,5),L(8,5),M(13,5),L(22,5),M(2,12),L(15,12),M(20,12),L(22,12),M(2,19),L(5,19),M(10,19),L(22,19),...circle(10.5,5,2.5),...circle(17.5,12,2.5),...circle(7.5,19,2.5)],
  db:[M(3,5),B(3,1,21,1,21,5),B(21,9,3,9,3,5),L(3,19),B(3,23,21,23,21,19),L(21,5),M(3,12),B(3,16,21,16,21,12)],
  chat:[M(3,3),L(21,3),L(21,17),L(10,17),L(4,22),L(4,17),L(3,17),L(3,3),M(7,8),L(17,8),M(7,12),L(14,12)],
  person:[...circle(12,6,4),M(4,22),L(4,19),B(4,11,20,11,20,19),L(20,22)],
  eye:[M(1,12),B(7,2,17,2,23,12),B(17,22,7,22,1,12),...circle(12,12,3)],
  wrench:[M(15,2),L(15,7),L(20,7),L(23,4),B(24,12,18,14,14,11),L(5,21),B(2,24,0,20,3,18),L(12,9),B(9,5,12,2,15,2)],
  play:[...circle(12,12,10),M(9,6),L(18,12),L(9,18),L(9,6)],
  flag:[M(5,23),L(5,2),L(20,2),L(17,7),L(20,12),L(5,12)],
  return:[M(5,7),L(18,7),B(25,7,25,18,18,18),L(6,18),M(9,3),L(5,7),L(9,11)],
};
function icon(s,kind,x,y,size=48,color=C.blue,width=2.7){return pathShape(s,ICONS[kind],x,y,size,color,width,'none',`Icon ${kind}`);}
function panelHeading(s,t,x,y,w,size=22,color=C.ink){return text(s,t,x,y,w,42,size,color,true,'Panel heading');}
function punch(s,t){if(!t)return;line(s,64,622,100,622,C.coral,4);text(s,t,120,606,1060,46,18,C.ink,false,'Aphorism');}

const master=deck.masters.add('AGrav body');
box(master,0,0,14,720,C.blue);
text(master,'LLM / рабочая практика',64,681,780,20,10.5,C.muted,false,'Footer');
addSlideNumber(master,{position:{left:1158,top:678,width:58,height:25},style:{typeface:FONT,fontSize:'11pt',color:C.muted,alignment:'right',insets:0}});
const layout=deck.layouts.add('AGrav title and subtitle');layout.setParentLayoutId(master.id);
const titleSlot=defineLayoutSlot(layout,{name:'Title',type:'title',index:0,position:{left:64,top:40,width:1152,height:64},style:{typeface:FONT,fontSize:'32pt',bold:true,color:C.ink,insets:0,autoFit:'none'}});
const subSlot=defineLayoutSlot(layout,{name:'Subtitle',type:'subtitle',index:1,position:{left:64,top:112,width:1152,height:63},style:{typeface:FONT,fontSize:'18pt',color:C.muted,insets:0,autoFit:'none'}});
function base(i){const c=copy.slides[i-1];const s=deck.slides.add({layoutId:layout.id});s.background.fill=C.paper;fillLayoutSlot(s,titleSlot,c.title);fillLayoutSlot(s,subSlot,c.subtitle);s.speakerNotes.text=makeSpeakerNotesParagraphs({cues:c.cues,sources:c.sources});return [s,c];}
function notes(s,c){s.speakerNotes.text=makeSpeakerNotesParagraphs({cues:c.cues,sources:c.sources});}

// 1. Minimal cover, original palette and an editable checklist illustration.
{
 const c=copy.slides[0],s=deck.slides.add();s.background.fill=C.ink;
 box(s,0,0,18,720,C.coral);
 text(s,'Работа с\nLLM-агентами',68,136,740,166,46,C.white,true,'Title');
 text(s,'От задачи до проверенного результата',72,342,675,94,25,C.light,false,'Subtitle');
 text(s,'Инструкции, контекст и память\nна одном инженерном примере',72,470,645,86,20,C.light);
 icon(s,'clipboard',867,170,260,C.white,7);
 box(s,1040,365,146,118,C.blue,'none',18);
 icon(s,'chat',1070,389,80,C.white,4);
 text(s,'AGrav',72,639,210,30,17,C.white,true);
 text(s,'14 декабря 2026',72,681,370,22,11,C.light,false,'Date',{italic:true});
 notes(s,c);
}
// 2. A request tied to a deliberately schematic UI, never a fake screenshot.
{
 const [s,c]=base(2);
 icon(s,'target',64,202,48);
 panelHeading(s,'Задача: поиск каналов',132,205,600);
 text(s,'Добавь поиск по подстроке\nв существующий список каналов.',64,270,655,98,24,C.ink,true);
 const req=[['Регистр','«аВл» и «АВЛ» дают один результат'],['Пустая строка','Возвращает допустимый список'],['Выбор','Сохраняется, пока канал видим']];
 req.forEach((v,i)=>{const y=390+i*61;icon(s,'check',66,y+2,27,C.green,2.3);text(s,v[0],109,y,180,31,18,C.ink,true);text(s,v[1],300,y,445,48,18,C.ink);});
 box(s,802,211,400,351,C.white,C.line,12);
 text(s,'Список каналов',830,234,345,40,20,C.ink,true);
 box(s,829,293,345,52,C.paper,C.line,7);icon(s,'search',842,305,27,C.blue,2.2);text(s,'аВл',887,302,250,37,20,C.ink);
 text(s,'Давление масла',834,378,338,40,20,C.ink);
 box(s,820,433,363,54,C.paleBlue,'none',4);text(s,'Давление топлива',834,443,338,40,19,C.blue,true);
 text(s,'Схема интерфейса, учебный пример',829,516,351,26,12,C.muted);
 punch(s,c.punchline);
}
// 3. Four layers in a flat 2x2 layout, with an actual example in each.
{
 const [s,c]=base(3);
 const cells=[['sliders','Общие инструкции','Язык ответа и порядок работы','«Проверяй результат по источнику»',64,211,C.coral],['route','Маршрутизатор','Выбирает нужный навык','Поиск каналов: channel-picker-search',667,211,C.blue],['book','Профильный skill','Описывает повторяемый метод','Правила фильтрации и выбора',64,411,C.cyan],['folder','Правила проекта','Задают команды и ограничения','Где форма, как собрать и проверить',667,411,C.gold]];
 cells.forEach(([ic,h,a,b,x,y,col])=>{icon(s,ic,x,y,48,col);panelHeading(s,h,x+70,y,476);text(s,a,x+70,y+53,476,44,20);text(s,b,x+70,y+105,476,54,18,C.muted);});
 line(s,633,211,633,575,C.line,1.4);
}
// 4. Before / after: examples use the same rule, linked to one named owner.
{
 const [s,c]=base(4);
 panelHeading(s,'Копии расходятся',64,204,522,24);
 panelHeading(s,'Оригинал и ссылки',686,204,522,24);
 const ys=[287,375,463];
 const left=[['AGENTS.md','«Проверять фильтр»'],['Чек-лист','«Проверять регистр»'],['Старый промт','«Выбор? Уже не помню»']];
 left.forEach((v,i)=>{icon(s,'document',68,ys[i],42,C.coral);text(s,v[0],131,ys[i]-1,205,40,19,C.ink,true);text(s,v[1],335,ys[i]-1,265,66,18,C.muted);});
 line(s,633,208,633,560,C.line,1.5);
 const owner=box(s,716,281,470,118,C.paleBlue,'none',8);icon(s,'book',741,303,55,C.blue,3);text(s,'channel-picker-search',817,303,350,37,21,C.ink,true);text(s,'Полное правило фильтрации',817,346,350,36,18,C.muted);
 const a=box(s,704,490,222,70,C.white,C.line,5),b=box(s,968,490,222,70,C.white,C.line,5);
 text(s,'Маршрутизатор',722,510,190,36,18,C.ink,true);text(s,'Проект',986,510,192,36,18,C.ink,true);
 s.shapes.connect(a,owner,{kind:'elbow',fromSide:'top',toSide:'bottom',line:{style:'solid',fill:C.blue,width:2},tail:{type:'triangle',width:'sm',length:'sm'}});
 s.shapes.connect(b,owner,{kind:'elbow',fromSide:'top',toSide:'bottom',line:{style:'solid',fill:C.blue,width:2},tail:{type:'triangle',width:'sm',length:'sm'}});
 punch(s,c.punchline);
}
// 5. Find the smallest useful context and keep a visible evidence boundary.
{
 const [s,c]=base(5);
 const steps=[['chat','Вопрос','Где меняется\nвыбранный канал?',64,C.coral],['search','Поиск','Найти форму\nи обработчик',376,C.blue],['code','Первоисточник','Прочитать код\nи вызовы',688,C.cyan],['check','Вывод','Сформулировать\nпроверяемый факт',1000,C.green]];
 steps.forEach(([ic,h,b,x,col],i)=>{icon(s,ic,x+64,208,67,col,3);panelHeading(s,h,x,305,221,21);text(s,b,x,362,221,102,19);if(i<3)arrow(s,x+215,245,x+287,245,C.line);});
 box(s,64,509,1152,77,C.paleBlue,'none',6);
 text(s,'MemoryDB находит записи. Агент проверяет исходный файл.',88,524,1103,47,20,C.ink,true);
}
// 6. Native editable table: expected behavior, no invented PASS result.
{
 const [s,c]=base(6);
 icon(s,'clipboard',65,202,48,C.green);
 text(s,'Проверяем поведение на одном и том же списке',133,207,1070,45,22,C.ink,true,'Panel heading');
 const values=[['Сценарий','Действие','Ожидаемый результат'],['Подстрока и регистр','Ввести «аВл», затем «АВЛ»','В обоих случаях найдено «Давление масла»'],['Пустая строка','Очистить поле поиска','Полный допустимый список'],['Выбор канала','Сузить список, затем выбрать другую строку','Видимый выбор сохранён. Другой выбор даёт его ID и имя.']];
 const t=s.tables.add({rows:4,columns:3,left:64,top:278,width:1152,height:316,columnWidths:[300,393,459],values});
 t.borders.assign({style:'solid',fill:C.line,width:1});
 for(let r=0;r<4;r++)for(let col=0;col<3;col++){const cell=t.getCell(r,col);cell.fill=r===0?C.ink:r%2?C.white:'#EEF1F4';cell.text.style={typeface:FONT,fontSize:r===0?'18pt':'18pt',bold:r===0,color:r===0?C.white:C.ink,insets:{left:16,right:16,top:12,bottom:10},verticalAlignment:'middle'};}
 t.rows[0].height=62;t.rows[1].height=76;t.rows[2].height=68;t.rows[3].height=110;
 punch(s,c.punchline);
}
// 7. The three persistent traces and the way back in a new chat.
{
 const [s,c]=base(7);
 const steps=[['document','Журнал проекта','Что изменили\nЧем проверили\nЧто осталось',64,C.blue],['route','Состояние работ','Короткий статус\nСледующий шаг\nСсылка на журнал',468,C.cyan],['db','MemoryDB','Проверенный факт\nТег проекта\nИсточник: журнал',872,C.gold]];
 steps.forEach(([ic,h,b,x,col],i)=>{icon(s,ic,x+96,205,70,col,3);panelHeading(s,h,x,311,320,24);text(s,b,x,372,320,123,20);if(i<2)arrow(s,x+321,244,x+377,244,C.line);});
 line(s,64,529,1216,529,C.line,1.3);icon(s,'return',67,552,43,C.blue);
 text(s,'Новый чат: найти запись, открыть журнал, продолжить со следующего шага',133,547,1080,59,20,C.ink,true);
 punch(s,c.punchline);
}
// 8. Roles retain the user's names but explain who does what.
{
 const [s,c]=base(8);
 const roles=[['target','Координатор','Погоняла','Сверяет результат\nс исходной целью',64,C.coral],['code','Код и тесты','Тыжпрограммист','Проверяет изменения\nи сценарии ошибок',364,C.blue],['eye','Интерфейс','МамкинДизайнер','Проверяет поведение\nи читаемость',664,C.cyan],['wrench','Автоматизация','ЛениваяЖопа','Убирает повторяемую\nручную работу',964,C.gold]];
 roles.forEach(([ic,h,n,b,x,col])=>{icon(s,ic,x,202,62,col,3);panelHeading(s,h,x,295,250,21);text(s,n,x,342,250,45,17,C.muted);text(s,b,x,402,250,90,19);});
 box(s,64,526,1152,69,C.ink,'none',6);text(s,'Основной агент интегрирует. Проверяющие не правят его файлы одновременно.',87,541,1105,49,19,C.white,true);
 punch(s,c.punchline);
}
// 9. Two deliberate levels, not a catalog of everything installed.
{
 const [s,c]=base(9);
 icon(s,'play',65,202,55,C.blue);panelHeading(s,'Для первой задачи',141,211,465,24);
 icon(s,'sliders',690,202,55,C.cyan);panelHeading(s,'Когда появляется нужда',766,211,445,24);
 const left=[['folder','Один проект','Исходники и команда проверки'],['book','Короткие правила','Один подходящий skill'],['document','Журнал','Результат и следующий шаг']];
 const right=[['db','MemoryDB','Искать решения между чатами'],['search','Поиск по базе','Поднимать контекст большого проекта'],['person','Второй агент','Независимо проверить результат']];
 [left,right].forEach((list,k)=>list.forEach(([ic,h,b],i)=>{const x=k?690:64,y=310+i*94;icon(s,ic,x,y,38,k?C.cyan:C.blue,2.4);text(s,h,x+62,y-2,455,36,20,C.ink,true);text(s,b,x+62,y+36,455,49,18,C.muted);}));
 line(s,637,205,637,591,C.line,1.4);
}
// 10. Architecture before implementation; simplified, editable ownership graph.
{
 const [s,c]=base(10);
 const steps=[['01','Спроектировать','Границы модулей, классы,\nвладение и потоки данных.'],['02','Построить граф','Graphify: карта связей,\nклассов и исходников.'],['03','Развивать по карте','Найти владельца функции,\nправить код и обновлять граф.']];
 steps.forEach(([n,h,b],i)=>{const y=200+i*127;text(s,n,64,y,66,41,23,C.blue,true);text(s,h,132,y,470,40,23,C.ink,true);text(s,b,132,y+43,470,72,18,C.muted);});
 line(s,625,195,625,574,C.line,1);
 text(s,'Фрагмент архитектуры SignalStudio',660,193,556,45,20,C.ink,true);
 function node(h,b,x,y,w,fill){const n=box(s,x,y,w,82,fill,C.line,5);text(s,h,x+10,y+9,w-20,32,19,C.ink,true,'Class name',{alignment:'center'});text(s,b,x+8,y+42,w-16,32,13,C.muted,false,'Contract',{alignment:'center'});return n;}
 const project=node('TProject','владелец данных',819,260,240,C.paleBlue);
 const signal=node('TSignal','отсчёты и метаданные',663,410,238,C.white);
 const operator=node('TOperator','параметры и расчёт',978,410,238,C.white);
 line(s,939,342,939,366,C.blue,2);line(s,782,366,1097,366,C.blue,2);
 arrow(s,782,366,782,410,C.blue);arrow(s,1097,366,1097,410,C.blue);
 text(s,'владеет',952,340,125,24,13,C.blue);
 arrow(s,978,456,901,456,C.cyan);
 text(s,'ссылки, не владение',744,507,392,29,14,C.cyan,false,'Reference label',{alignment:'center'});
 const link=text(s,'Открыть архитектуру и графы',660,545,555,32,16,C.blue,true,'Link');link.hyperlink={uri:'https://github.com/Oburec1985/SignalStudio/blob/main/docs/ARCHITECTURE.md',isExternal:true};
 box(s,64,598,1152,62,C.paleBlue,'none',6);
 text(s,'Граф — навигация. Контракты сверяем по коду и AGENTS.md.',84,613,1110,39,19,C.ink,true);
}
// 11. Actual projects; use the author's original screenshot, never a fabricated UI.
{
 const [s,c]=base(11);
 const signalLink=text(s,'SignalStudio',64,185,700,44,24,C.ink,true,'Link');signalLink.hyperlink={uri:'https://github.com/Oburec1985/SignalStudio',isExternal:true};
 text(s,'Обработка сигналов, спектры, графики и 3D-геометрия',64,230,700,60,17,C.muted);
 const screenshotPath=path.join(root,'src/assets/signalstudio.png');
 const screenshotBytes=await fs.readFile(screenshotPath).catch(e=>{if(e.code==='ENOENT')throw new Error('Missing src/assets/signalstudio.png: copy the author-provided screenshot before rebuilding. See docs/PROJECT_SLIDES_DRAFT.md.');throw e;});
 const shot=s.images.add({blob:new Uint8Array(screenshotBytes),contentType:'image/png',alt:'Скриншот SignalStudio: графики, спектры и 3D-геометрия'});
 shot.position={left:64,top:294,width:694,height:694*1019/1920};
 line(s,783,184,783,663,C.line,1);
 const games=[['Тетрис-стройка','Блоки, боссы, игровые события','https://github.com/Oburec1985/html-games/blob/main/tetris_stroyka_V6.6.html',C.blue],['Barin / «Барин»','Комедийные сцены, наблюдатели, поэзия','https://github.com/Oburec1985/html-games/blob/main/games/barin/README.md',C.coral],['Фехтовальная дуэль','Движения, парирования, сюжетная кампания','https://github.com/Oburec1985/html-games/blob/main/games/fencing-duel/README.md',C.cyan]];
 games.forEach(([h,b,url,col],i)=>{
  const y=202+i*145;
  if(i===0){[[0,0],[1,0],[1,1],[2,1]].forEach(([dx,dy])=>box(s,810+dx*15,y+10+dy*15,14,14,col));}
  else if(i===1){icon(s,'book',810,y+7,42,col,2.4);}
  else{pathShape(s,[M(3,3),L(21,21),M(3,21),L(21,3),M(1,15),L(9,23),M(15,23),L(23,15)],810,y+3,45,col,2.4);}
  const link=text(s,h,870,y,346,45,21,C.ink,true,'Link');link.hyperlink={uri:url,isExternal:true};
  text(s,b,870,y+50,346,76,18,C.muted);
  if(i<2)line(s,808,y+126,1216,y+126,C.line,0.8);
 });
}
// 12. Actionable closing with the same example, no generic motivational filler.
{
 const [s,c]=base(12);
 icon(s,'flag',64,205,74,C.coral,3.8);
 text(s,'Один полный проход',168,217,1012,60,29,C.ink,true,'Panel heading');
 const steps=[['01','Критерии','Опишите ожидаемое\nповедение',64],['02','Проверка','Попросите показать\nрезультаты сценариев',468],['03','Продолжение','В новом чате найдите\nзапись и следующий шаг',872]];
 steps.forEach(([n,h,b,x])=>{text(s,n,x,326,310,68,34,C.blue,true);panelHeading(s,h,x,413,322,22);text(s,b,x,472,322,85,20);});
 punch(s,c.punchline);
}
// 13. Reference material explains actual components without overselling them.
{
 const [s,c]=base(13);
 icon(s,'db',65,207,62,C.blue,3);panelHeading(s,'MemoryDB',152,219,420,26);
 text(s,'Факты и решения',64,313,530,43,22,C.ink,true);text(s,'Короткие подтверждённые записи\nс контекстом проекта и источником',64,363,530,87,20);
 text(s,'Заметки и исходники',64,473,530,43,22,C.ink,true);text(s,'Поиск заметок даёт путь и фрагмент.\nПоиск кода может дать диапазон строк.',64,523,530,84,19);
 line(s,633,206,633,609,C.line,1.4);
 icon(s,'book',689,207,62,C.cyan,3);panelHeading(s,'Навыки по задаче',776,219,425,26);
 const names=[['channel-picker-search','Поиск и выбор каналов'],['error-investigation','Гипотезы и доказательства'],['project-iteration-log','Сохранение результата']];
 names.forEach((v,i)=>{let y=315+i*101;text(s,v[0],689,y,522,41,20,C.ink,true);text(s,v[1],689,y+44,522,40,19,C.muted);});
}
// 14. Installation reference with honest historical verification scope.
{
 const [s,c]=base(14);
 const steps=[['folder','1. Подготовить','Python и PowerShell\nна Windows\nПриложение-агент',64],['play','2. Установить','Распаковать комплект\ninstall.ps1\nverify.ps1 -FullLaunch',468],['check','3. Проверить','Подключить MCP\nНайти запись в MemoryDB\nОткрыть файл-источник',872]];
 steps.forEach(([ic,h,b,x])=>{icon(s,ic,x,202,58,C.blue,3);panelHeading(s,h,x,286,322,23);text(s,b,x,345,322,103,19);});
 box(s,64,466,1152,84,C.paleBlue,'none',6);
 text(s,'Smoke-test использует временную базу. Для проверки агента возьмите документ рабочего vault.',87,483,1105,61,19,C.ink,true);
 text(s,'Комплект проверяли 13.10.2026 в чистых папках на Windows. Другой ПК и другой харнесс требуют своей проверки.',64,575,1152,54,15.5,C.muted);
 const link=text(s,'Открыть пошаговую инструкцию',64,642,850,31,16,C.blue,true,'Link');link.hyperlink={uri:'https://github.com/Oburec1985/llm-workplace-presentation/blob/main/docs/WORKPLACE_SETUP.md',isExternal:true};
}

if(deck.slides.items.length!==14)throw new Error('Expected 14 slides');
const candidate=path.join(build,'candidate.pptx');
await(await PresentationFile.exportPptx(deck)).save(candidate);
for(let i=0;i<deck.slides.items.length;i++){
 const png=await deck.export({slide:deck.slides.items[i],format:'png',scale:1});
 await fs.writeFile(path.join(build,`slide-${String(i+1).padStart(2,'0')}.png`),new Uint8Array(await png.arrayBuffer()));
 console.log(`Rendered ${i+1}/14`);
}
await fs.writeFile(path.join(build,'deck.json'),JSON.stringify(deck.toProto()));
await fs.writeFile(path.join(build,'build-info.json'),JSON.stringify({skill,python,font:FONT,slides:14,version:'v4',date:'2026-12-14'},null,2));
if(process.argv.includes('--finalize')){
 const final=path.join(output,'LLM_workplace_Agrav_v4.pptx');
 const revision=String(Date.now());
 const checked=path.join(build,'validated',revision,'LLM_workplace_Agrav_v4.pptx');
 const receipt=path.join(build,`validation-${revision}.json`);
 await fs.mkdir(path.dirname(checked),{recursive:true});
 await finalizePresentation({workspaceDir:root,candidatePath:candidate,finalPath:checked,explicitTotalSlideCount:14,requiredNativeTableOwnerSlides:[6],requiredNativeChartOwnerSlides:[],pythonExecutable:python,integrityValidatorPath:path.join(skill,'container_tools/inspect_presentation_package_integrity.py'),layoutValidatorPath:path.join(skill,'container_tools/inspect_presentation_layout_geometry.py'),layoutArgs:['--expected-slide-size-emu','12192000,6858000','--validate-bullet-geometry','--require-native-table-slide','6'],fontPolicy:{basis:'design',families:[FONT]},verifyArtifactToolImport:true,receiptPath:receipt});
 await fs.copyFile(checked,final);
 await fs.copyFile(receipt,path.join(build,'validation.json'));
 console.log(final);
}
