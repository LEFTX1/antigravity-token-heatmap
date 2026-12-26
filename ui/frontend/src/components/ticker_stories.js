// Each row describes one fact, with four ways of asking about it. Closers
// belong to just one card. Only the visible line becomes HTML.
const closers = {
  input: '上下文请系好安全带|模型先划重点|这题开卷|请签收脑洞|按下回车开席|给灵感留个座|背景交代完毕|先读题再动笔|这回带了参考书|提示词已上桌|这单送到模型门口|前情提要送达|脑洞已装箱|回车键是发射键',
  output: '光标还在冒烟|请批阅|键盘申请调休|收件箱有动静|字里行间有电|新鲜出炉|这份回信有分量|光标跑完一圈|稿纸请续杯|收下这份脑力外卖|复制键准备就绪|打印机先别慌|请查收电子墨水|句号来收尾',
  throughput: '缓存也来帮忙|数据在跑接力|吞吐站报数|下一站是显存|流水线有节奏|给带宽递杯水|数字在赶路|算力列车进站|这是后台的脚步声|机房有回音|进度条熟门熟路|请看里程表|数据也有早高峰|传送带转起来了',
  brain: '脑内开了个会|草稿纸有点热|容我再想想|灵感正在排队|先别急着按发送|大脑后台营业|橡皮擦有话说|想法在打草稿|脑回路绕了个弯|小灯泡亮了|推理也要热身|思路正在铺路|脑内白板请翻面|这是答案的幕后',
  code: '撤销键保持警觉|光标来过这里|保存键听见了|文件夹有新故事|给缩进留点位置|分号探头围观|版本库准备拍照|编辑器亮着灯|注释在旁边看着|先让测试说话|括号找到了队友|差异视图请就位|回车键留下脚印|构建前先深呼吸',
  terminal: '工具箱响了一声|终端请接棒|扳手就位|回车键有编制|自动化来搭把手|命令行在值班|又到动手环节|工具箱没白带|鼠标可以歇一会|脚本穿上了工装|键盘响起施工曲|光标在等回执|控制台有回音|机械臂请就位',
  orbit: '雷达转了一圈|放大镜已就位|下一站去找证据|线索请排队|搜索框有脚印|打开地图看一眼|前方还有链接|侦察队报数|给好奇心续航|带着问号出发|书签夹好这一页|情报台亮灯|别忘了核对出处|给线索编个号',
  fire: '日历悄悄翻页|点亮一格算一格|存档点就在这里|也给休息留一格|给今天盖个章|明天再写一行|打卡本有故事|小火苗报到|给坚持鼓个掌|进度已留档|日历记得这件事|今天也有彩蛋|慢慢来照样算数|下次见继续读档',
};
for (const key of Object.keys(closers)) closers[key]=closers[key].split('|');

function tickerFacts(data,fmtNum) {
  const s=data.summary||{},t=data.tools||{},l=data.leverage||{},m=data.momentum||{};
  const days=+s.activeDays||0,calls=+s.totalCalls||0,chats=+s.mainConvs||0;
  const input=+s.totalInput||0,output=+s.totalOutput||0,total=+s.totalProcessed||0;
  const think=+s.thinkingChars||0,nThink=+s.thinkingCalls||0;
  const writes=+t.writes||0,reads=+t.reads||0,tools=+t.total||0,cmd=+t.commands||0;
  const web=+t.webSearches||0,browser=+t.browserOps||0,scout=web+browser,subs=+s.subConvs||0;
  const longest=+s.longestStreak||0,current=+s.currentStreak||0;
  const num=n=>Number.isFinite(+n)?(+n<10000?Math.round(+n).toLocaleString():fmtNum(Math.round(+n))):'—';
  const avg=(n,d)=>d?num(n/d):'—';
  const pct=(n,d)=>d?+(100*n/d).toFixed(1)+'%':'—';
  const times=n=>num(n)+' 次';
  const ratio=(n,d)=>d?+(n/d).toFixed(1)+' 倍':'—';
  const weekIn=Math.max(0,(m.cur7Fresh||0)-(m.cur7Output||0));
  const chars=+l.outChars||0;
  return {
    input:[
      ['给模型喂了|提示词进站|模型收到|入场的上下文',num(input)+' 枚'],
      ['平均每轮喂|每轮平均带|一轮平均装|模型每轮读',avg(input,calls)+' 枚'],
      ['活跃日均输入|日均投喂|日均进货|日均上行',avg(input,days)+' 枚'],
      ['每场平均输入|每场平均带上|对话平均载重|单场平均上行',avg(input,chats)+' 枚'],
      ['近七天送去|近七日投喂|七天进货|近七日输入',num(weekIn)+' 枚'],
      ['输入是输出的|读入是生成的|输入约为输出的|上行是下行的',ratio(input,output)],
      ['每千枚净耗输入|每千枚里读入|净耗每千枚输入|净耗千枚中喂入',avg(input*1000,input+output)+' 枚'],
      ['输入占净耗|净耗里输入占|新输入份额|净耗中上行占',pct(input,input+output)],
      ['按千枚装袋约|每包一千枚约|千枚小包约|千枚一袋可装',num(input/1000)+' 袋'],
      ['按万枚装箱约|每箱一万枚约|万枚大箱约|万枚一箱可装',num(input/10000)+' 箱'],
      ['按千枚一包日均|每包千枚日均|按千枚装日均|千枚装日均',avg(input,1000*days)+' 包'],
      ['每百轮平均读入|百轮平均投喂|每百轮输入约|百轮平均上行',avg(input*100,calls)+' 枚'],
    ],
    output:[
      ['模型回信共|累计吐出|输出端交稿|收到模型回礼',num(output)+' 枚'],
      ['每轮平均回信|每轮平均写出|单轮平均交稿|每轮平均吐出',avg(output,calls)+' 枚'],
      ['日均出稿|活跃日均生成|日均模型回信|日均输出',avg(output,days)+' 枚'],
      ['每场平均生成|单场平均产出|每场平均交稿|对话平均回信',avg(output,chats)+' 枚'],
      ['近七日出炉|七天生成|近七日交稿|最近七天写出',num(m.cur7Output)+' 枚'],
      ['输出占净耗|净耗中回信占|生成份额|净耗里输出占',pct(output,input+output)],
      ['共铺开|累计成稿|生成文字共|电子墨水写下',num(chars)+' 字'],
      ['每页五百字约|按五百字分页|五百字稿纸约|五百字一页约',num(chars/500)+' 页'],
      ['按千字一篇约|千字短篇约|每篇千字约|千字篇幅约',num(chars/1000)+' 篇'],
      ['每分钟读五百字约|按五百字每分钟|按每分五百字读|每分钟看五百字',num(chars/30000)+' 小时'],
      ['平均每轮写|每轮平均字数|每轮平均成稿|单轮平均落笔',avg(chars,calls)+' 字'],
      ['每场平均写下|单场平均字数|每场平均篇幅|对话平均成稿',avg(chars,chats)+' 字'],
    ],
    throughput:[
      ['算力车站过客|累计搬运|总吞吐|含缓存共处理',num(total)+' 枚'],
      ['缓存回放|复用旧上下文|从缓存取回|缓存接力',num(s.totalCache)+' 枚'],
      ['缓存命中率|缓存打中率|复用命中率|缓存命中',num(s.cacheHitRate)+'%'],
      ['日均吞吐|日均运输量|每天平均处理|活跃日均流量',avg(total,days)+' 枚'],
      ['每轮平均吞吐|单轮平均处理|每轮平均搬运|一轮平均流量',avg(total,calls)+' 枚'],
      ['单场平均吞吐|每场平均搬运|对话平均流量|每场平均处理',avg(total,chats)+' 枚'],
      ['最长上下文|上下文峰值|最满的一窗|窗口最高水位',num(data.contextHealth?.maxCtx)+' 枚'],
      ['缓存占总量|缓存占吞吐|复用部分占|总量中缓存占',pct(s.totalCache||0,total)],
      ['总量约是净耗的|吞吐是净耗的|含缓存约为净耗的|吞吐约为净耗的',ratio(total,input+output)],
      ['百万枚一车约|每车百万枚约|百万枚货车约|按百万枚装车',num(total/1e6)+' 车'],
      ['每百轮吞吐约|百轮平均处理|百轮平均流量|每百轮搬运约',avg(100*total,calls)+' 枚'],
      ['平均每天复用|日均缓存搬运|日均缓存回放|日均从缓存读',avg(s.totalCache||0,days)+' 枚'],
    ],
    brain:[
      ['脑内草稿|幕后推演|思考手稿|深思累计写下',num(think)+' 字'],
      ['脑内会议|深思启动|推演开场|思考回路启动',times(nThink)],
      ['每次平均深思|推演平均篇幅|每次平均打稿|一次深思平均',avg(think,nThink)+' 字'],
      ['日均动脑|日均开启推演|每天平均深思|日均开脑洞',avg(nThink,days)+' 次'],
      ['单场平均推演|每场平均深思|对话平均动脑|每场平均开会',avg(nThink,chats)+' 次'],
      ['深思轮次占|推演占全部轮次|动脑回合占|思考轮次占比',pct(nThink,calls)],
      ['近七日动脑|最近七天推演|近七天思考|近七日深思',times(m.cur7Thinking)],
      ['每天平均打稿|日均深思写下|日均推演篇幅|日均脑内草稿',avg(think,days)+' 字'],
      ['单场平均草稿|每场平均推演量|对话平均思考量|每场平均打稿',avg(think,chats)+' 字'],
      ['每页五百字约|五百字分页|按五百字折合|五百字一页约',num(think/500)+' 页'],
      ['万字一章约|每章万字约|脑内万字章节约|按万字分章',num(think/10000)+' 章'],
      ['每行二十字约|按二十字换行|二十字一行约|草稿每行二十字',num(think/20)+' 行'],
    ],
    code:[
      ['写入键按了|累计动笔|代码落盘|文件写入',times(writes)],
      ['翻看源码|源码开卷|文件读取|翻阅文件',times(reads)],
      ['足迹覆盖文件|触达文件|光标走过文件|独立文件路径',num(s.uniqueFilesCount)+' 个'],
      ['新建文件|空白页开工|新文件落地|文件从零起步',times(s.newFileWrites)],
      ['局部精修|定点改动|小刀修补|局部编辑',times(s.editOps)],
      ['日均写入|日均落笔|活跃日均改写|每天平均落盘',avg(writes,days)+' 次'],
      ['日均读文件|日均翻源码|每天平均读取|日均阅读文件',avg(reads,days)+' 次'],
      ['每场平均落笔|对话平均改写|单场平均写入|每场平均落盘',avg(writes,chats)+' 次'],
      ['每场平均翻阅|单场平均读取|每场平均读文件|每场平均看源码',avg(reads,chats)+' 次'],
      ['读写合计|文件来回共|翻看加落笔|读和写一共',times(reads+writes)],
      ['写入占读写|文件操作里写占|读写中改写占|读写中落笔占',pct(writes,reads+writes)],
      ['每百轮约写入|百轮平均改写|每百轮落盘约|百轮平均动笔',avg(writes*100,calls)+' 次'],
    ],
    terminal:[
      ['工具箱开启|工具出勤|累计叫来工具|工具接单',times(tools)],
      ['终端出勤|命令行开工|命令执行|终端收到指令',times(cmd)],
      ['命令占工具|终端出场率|命令行占比|工具中终端占',pct(cmd,tools)],
      ['工具中读写占|文件读写份额|读写出场率|工具里读写占',pct(reads+writes,tools)],
      ['平均每场调用|单场平均开工|对话平均用工具|每场平均接单',avg(tools,chats)+' 次'],
      ['日均叫来工具|日均工具开工|活跃日均调用|每天平均接单',avg(tools,days)+' 次'],
      ['每百轮约调用|百轮平均开工|每百轮工具出勤|百轮平均接单',avg(tools*100,calls)+' 次'],
      ['单场平均下命令|每场平均用终端|对话平均跑命令|每场平均敲命令',avg(cmd,chats)+' 次'],
      ['日均敲命令|日均叫来终端|每天平均跑命令|日均执行命令',avg(cmd,days)+' 次'],
      ['工具里读取占|文件读取份额|工具中阅读占|读取出场率',pct(reads,tools)],
      ['每千次调用约写|千次工具约落盘|每千次约改写|千次调用约动笔',avg(writes*1000,tools)+' 次'],
      ['每问平均派活|每条指令平均调用|每问工具平均出勤|一问平均用工具',(+l.toolsPerPrompt||0)+' 次'],
    ],
    orbit:[
      ['联网出发|侦察队出勤|雷达探路|联网行动共',times(scout)],
      ['派出子代理|分队出动|调来外援|子代理报到',num(subs)+' 个'],
      ['搜索框出勤|联网检索|发起搜索|出门搜线索',times(web)],
      ['浏览器出手|浏览器操作|页面上动手|浏览器出勤',times(browser)],
      ['搜索占侦察|联网中检索占|检索出场率|侦察里搜索占',pct(web,scout)],
      ['浏览占侦察|浏览器出场率|联网里浏览占|侦察中浏览占',pct(browser,scout)],
      ['每天平均出发|日均联网行动|日均出门探路|活跃日均侦察',avg(scout,days)+' 次'],
      ['每场平均探路|单场平均联网|每场平均出动|对话平均侦察',avg(scout,chats)+' 次'],
      ['日均检索|每天平均搜|日均搜索出勤|日均搜线索',avg(web,days)+' 次'],
      ['每百轮侦察约|百轮平均探路|每百轮联网约|百轮平均出动',avg(scout*100,calls)+' 次'],
      ['主对话|主线任务|主对话共|主线开场',num(chats)+' 场'],
      ['主线加支线|主副对话合计|对话节点一共|主子任务共',num(chats+subs)+' 个'],
    ],
    fire:[
      ['日历亮了|累计出勤|活跃足迹|亮灯的日子',num(days)+' 天'],
      ['最长不断档|连击纪录|最远连续跑了|最长亮灯',num(longest)+' 天'],
      ['当前连击|这一棒已跑|眼下连续亮灯|本轮连续出勤',num(current)+' 天'],
      ['纪录折合|最长连击约|最久连续约|连击最高约',+(longest/7).toFixed(1)+' 周'],
      ['对话来回|累计交手|总共过招|问答接力',num(calls)+' 轮'],
      ['日均过招|每天平均来回|活跃日均交互|日均接力',avg(calls,days)+' 轮'],
      ['每场平均过招|单场平均来回|每场平均交手|对话平均持续',avg(calls,chats)+' 轮'],
      ['已点亮勋章|勋章入袋|累计解锁|荣誉墙亮起',num((data.achievements||[]).filter(a=>a.unlocked).length)+' 枚'],
      ['打破纪录还差|新纪录倒数|破纪录还差|再破纪录需要',Math.max(1,longest+1-current)+' 天'],
      ['距下个整周|凑整周还差|下个七天节点|再凑整周还需',(7-current%7)+' 天'],
      ['日均净耗|每天平均燃料|活跃日均消耗|日均算力口粮',avg(input+output,days)+' 枚'],
      ['累计活跃折合|活跃天数约|出勤合计约|亮灯日子约',+(days/7).toFixed(1)+' 周'],
    ],
  };
}

// Interleave facts before reusing a phrasing. No array of thousands of DOM strings.
export function addTickerStories(cards,data,fmtNum,format,funMode=false) {
  const facts=tickerFacts(data,fmtNum);
  cards.forEach((card,index)=>{
    const rows=facts[card.icon].filter(([,val])=>!val.includes('—'));
    const endings=closers[card.icon];
    const original=card.slides;
    if (!funMode) {
      // High-density factual slides only by default (#16)
      card.slideCount=original.length;
      card.slideAt=step=>original[step%original.length];
      return;
    }
    const variants=4*endings.length*rows.length;
    const spacing=Math.max(2,Math.floor(variants/card.slides.length));
    card.slideCount=variants+original.length;
    card.slideAt=step=>{
      const pos=step%card.slideCount;
      const lead=Math.min(8,spacing-1);
      if(pos%spacing===lead && pos<spacing*original.length)return original[Math.floor(pos/spacing)];
      const slot=pos-Math.min(original.length,Math.floor((pos+spacing-1-lead)/spacing));
      const stride=rows.length===12 ? 5 : 1;
      const row=(slot*stride+index*2)%rows.length;
      const cycle=Math.floor(slot/rows.length);
      const [options,value]=rows[row];
      const prefix=options.split('|')[(cycle+row)%4];
      const tail=endings[(slot%rows.length+cycle*3+Math.floor(cycle/4)+index)%endings.length];
      return format(prefix,value,tail);
    };
  });
  return cards;
}
