# Changelog

All notable changes to `antigravity-token-heatmap` are documented in this file.

## [3.7.1] - 2026-12-29

### Fixed
- **Gemini Helium 与 Orchestrator 模型归并及思考档位补齐 (`constants.rs` / `metadata.rs` / `aggregator.rs` / `session_curve.rs`)**：
  - 在 `EFFORT_SUFFIXES` 补充 `-tiered-xhigh`、`-tiered-minimal` 与 `-minimal`，彻底修复 `gemini-helium-tiered-xhigh` 被错误拆分为独立 `gemini-helium-tiered` 模型的问题（全量并入 `gemini-helium` / `Gemini Helium`）。
  - 统一规范 `gemini-4-helium` → `gemini-helium`、`gemini-pro-orchestrator` → `orchestrator-carbon`、`gemini-pro-orchestrator-helium` → `orchestrator-helium` 别名，先去空白并转小写再匹配；修复 `is_orchestrator` 判定以涵盖全部 `orchestrator-*` 变体；补齐 `post_message` / `read_board` / `swarm_wait` / `ask_user_question` 蜂群与交互工具标签及曲线活动分类。
- **修复扩展偏好设置无法落盘的静默故障 (`ui/frontend/src/main.js`)**：`persistExtPrefs()` 此前误调用不存在的 `save_ui_prefs_ext`，已修正为调用真实注册的 `save_ui_prefs` MCP 工具，恢复纯离线锁、热力图色阶、币种/单位、防录屏脱敏、画布高度与星标对话持久化。
- **补齐 Helium / Carbon / Haiku 品牌徽标 (`ui/frontend/src/visual/icons.js`)**：为 `getModelBrandSpec()` 补充太阳金 `He`（Gemini Helium）、曜石灰 `C`（Gemini 4 Carbon）与 Claude `Haiku` 品牌规格，消除列表、Command-K、曲线 HUD 与海报中回退为通用 `Ex` 灰色芯片的问题。
- **修复单场曲线 `topModel` 恒为默认值的缺陷 (`live_sessions.rs`)**：`get_single_session_curve_with_roots` 现优先从 `curve.points` 末步真实模型推导 `topModel`，不再在对话已有标题时恒定回退为 `orchestrator-neon`。
- **MCP Schema 与版本元数据对齐 (`mcp_stdio.rs` / `export_center.js` / `SKILL.md` / `gemini-extension.json`)**：补全 `get_heatmap_data.compact` 与 `get_live_sessions.limit` 参数 Schema，`serverInfo.version` 兜底改为编译期 `CARGO_PKG_VERSION`，移除导出与体检弹窗中硬编码的 `v3.6.0` 并对齐 `63-tier` 文档描述。

## [3.7.0] - 2026-12-26

### Added & Changed
- **对话星系升级为「四纪元恒星系演化 × 7 阶绝对天体 × 子代理卫星 × 晋级诞生演出」(`observatory.js` / `planet_art.js` / `engineering.js` / `aggregator.rs`)**：
  - 废除相对归一化与 ID 盲抽土星环：改由单场绝对 `fresh` Token 决定天体物理形态与真实对数尺度——`<80k 星尘微光` → `80k–300k 不规则岩质小行星 / 双尾冰彗星` → `300k–1.2M 无大气陨坑矮行星` → `1.2M–5M 类地行星` → `5M–20M 风暴气态巨星` → `20M–50M 卡西尼缝环状巨行星` → `50M+ 自发光对流伴恒星（带日珥耀斑）`。
  - 新增四纪元星系舞台与角落天文标尺：`纪元 I · 原行星盘 (0.8 AU)`（暖橙原恒星胚胎 + 双极喷流 + 动态开普勒尘埃吸积盘 + 虚线未开拓轨）、`纪元 II · 初成行星系 (4.5 AU)`（黄白主序星 + 柯伊伯带）、`纪元 III · 巨星帝国 (18 AU)` 与 `纪元 IV · 超巨星核 (64 AU)`（蓝白高能星核 + 衍射星芒 + 双旋臂星云）；含子代理对话自动在星球与特写周围真实公转对应数量的子代理卫星；`✧ 诞生` 回放新增星子吸积冲击波、光环由内向外展开与晋级浮标；移除星系顶栏冗余筛选/着色标签页，保持单行清爽布局。
- **全链路冷启并发化与 Electron 侧栏零空载渲染优化 (`metadata.rs` / `aggregator.rs` / `live_sessions.rs` / `scene.js` / `cash_cannon.js` / `habitat.js` / `main.js` / `layout.css` / `scenes.css`)**：
  - Rust 后端：`load_conv_meta_with_roots` 将 SQLite、目录扫描与多线程并行 `annotations/*.pbtxt` 零正则字节扫描并发执行，并新增单文件 `(mtime, size)` 缓存与 SQLite `-wal` 签名感知；`collect_heatmap_data` 将元数据、二进制缓存加载与实时运行时探针三路并发，合并扫描缓存并改为后台线程异步落盘 `transcript_cache_v11.bin`。
  - 前端渲染：`cash_cannon.js` 与 `habitat.js`（语言动物园）接入 `whenVisible` 视口懒挂载消除首屏离屏强制重排，`renderModals()` 无弹窗时短路跳过，`scene.js` 取消 1× 屏强制 1.55×–2.25× 过采样并收紧失焦/离窗休眠时间（1.2s–2.2s 即休眠让出 GPU 给对话流式吐字），收窄粘性顶栏与浮层 `backdrop-filter` 模糊半径。
- **全场景 100× 级动画性能与显存重构 (`scene.js` / `world_tree.js` / `cash_cannon.js` / `observatory.js` / `rhythm_stage.js` / `element_stage.js` / `live_stage3d.js` / `habitat.js`)**：引入物理不可见即停 + 离屏显存驱逐与秒级重载、全页/侧边栏焦点区分与移走鼠标转 30fps 长观赏巡航调度，闲置 Canvas 显存压降至 `0 MB`、活跃 CPU 降耗 `2.1×–10.9×`。
- **算力世界树光学深空、精准天际线与分段成长曲线 (`world_tree.js` / `atmosphere.js` / `growth.js` / `weather.rs`)**：
  - 支持配置国内/全球城市地区实时同步天气并全量模拟晴/多云/雨/雪/雷暴/雾/沙尘粒子与昼夜色温；
  - 精修 `C1` 平滑对比加权成长曲线与演出回放节奏，分层补齐飞鸟风筝、热气球/飞艇、双航线民航与高空探空气球、轨道火箭、三色极光、近地卫星链与空间望远镜等高空参照物；
  - 以光学级程序化星空穹顶替代低清贴图，并采用真实未截断 3D 天际线分离与瑞利消光裁切，杜绝低头俯视穿地与云层穿帮。
- **每周作息旋律合成器与卡片 3D 化精修 (`week_player.js` / `week_score.js` / `rhythm_stage.js` / `cash_cannon.js` / `engineering.js` / `stage_resize.js`)**：新增「每周旋律」本地合成演奏与 WAV 导出；金库支持自由拖动回看堆金过程并移除剧透预览；「AI 协作兵器与实作领域」无感并入「代码语言动物园」底部并支持一键折叠/展开（记住状态）；全站 6 大可视化画布窗口（世界树、等效金库、语言动物园、对话星系、24H/每周作息）统一支持底边拖拽缩放、快捷 `−`/`+`/`↺` 缩小放大与双击复原，其中语言动物园按窗口高度等比缩放全部动物与名牌且零重叠。
- **全仓冗余代码与死 CSS 深度清理**：移除完全废弃的 `arsenal_stage.js`（480 行）、`sphere_pile.js` 约 1,700 行旧版 2.5D 球堆模拟代码、`charts.js` 旧版 SVG 折线图、多处未引用导出函数、无用 Rust 辅助函数及 338 段废弃 CSS 规则，`ui/app.html` 体积净减 44.4 KB。
- **算力世界树成长演出 (`world_tree.js`)**：新增「算力世界树」沉浸式交互模块，按 Antigravity 第 1 天至今日的真实累计 Token 动态演化树高与实景参照背景——连续跨越行人 (`1.75m`) → 路灯 (`4.8m`) → 二层洋房 (`9.2m`) → 城市写字楼 (`135m`) → 东方明珠 (`468m`) & 哈利法塔 (`828m`) → 积云层 (`3.4km`) → 珠穆朗玛峰 (`8,848m`) & 民航巡航 (`10.8km`) → 卡门线极光 (`100km`) & 国际空间站 (`408km`) → 地球弧线 → 月球轨道 (`38.4万 km`) → 土星与深空星系；支持「演出成长 / 暂停」、`1×/2×/4×` 倍速、时间轴拖拽及 7 档实景尺度一键跳转（含未达成高度未来推演预览）。
- **实时星海 1:1 真实天文天体认领 (`celestial_catalog.js` × `sphere_pile.js`)**：升级「年度星海战局」为真实深空哈勃星海（多层银河星云、暗尘埃带、550+ 真实光谱背景星与远景旋涡星系，以及带日冕/衍射星芒的超巨星、气态条纹巨行星、土星光环与蓝白地球），每场对话按 Token 规模严格 1:1 认领天文学实名天体（`#1 盾牌座 UY` → `#2 大犬座 VY` → `仙王座 μ` → `参宿四` → `木星` → `土星` → `地球` → `月球` → IAU/Kepler/HD 实名星表），新增不拦截页面滚轮的 `＋`/`－`/`1×` 缩放漫游镜头、顶层防遮挡星图注记与底部认领铭牌。
- **等效价值与缓存省费 × 飘散钞票与「钞票枪」交互 (`cash_cannon.js`)**：移除右侧重复模型进度条，升级为深邃金库飘钞画布（随省费金额动态飘散 3D 翻飞百元美钞）与可点击/长按连发的「发射钞票枪」物理喷射交互及已发射金额实时计数。
- **代码语言动物园 (`engineering.js`)**：将静态语言格升级为全幅手绘全景动物园（天空飞鸟、草地牧栏、水塘鲸鱼），体型按占比呈现 5.6× 悬殊对比（`136px` 巨蟒至 `24px` 微型小浣熊），所有动物自主漫步、自动转向、避让留白、悬停驻足且离屏零 CPU 消耗。
- **实时对话列表：修复全红条 + 分页无滚动 + 排除归档 (`live_sessions.rs` / `live_cockpit.js`)**：修复历史空闲对话错误使用生命周期峰值导致 `按 Token` 排序下进度条全红的根因（改为精确同步末步当前 512k 上下文水位）；列表改为 6 条/页分页器彻底告别内部滚动条阻断页面滑动；新增「排除归档」筛选按钮（前后端协同过滤）。
- **架构去重与界面精简**：合并「主力模型」与「每日模型元素算力展柜」为统一「主力模型与每日元素展柜」（固定按全局占比排序的纵向元素层位 + 底部整合缓存率/调用数）；合并「AI 协作兵器库」与「实作领域」为单张「AI 协作兵器与实作领域」卡片并移除无意义的工作区文件夹列表；移除「心流续航与默契印记」冗余板块及导航栏无用按钮（全周期/30天/7天、搜战局、导出战报）。
- **成就殿堂默认紧凑化 + 63 枚勋章 3D 纹章重铸 (`heatmap_grid.js` / `medal_art.js`)**：默认收拢为单行紧凑陈列栏（段位进度 + TOP 6 荣耀陈列柜，高度压缩 4× 至 ~236px），按需一键展开全部 63 枚图鉴与 7 类筛选标签；全面升级 63 枚勋章的 3D 立体倒角、丝带扣环、浮雕阴影、Lv.5+ 桂冠与 Lv.10 至尊王冠工艺。
- **4K 典藏海报演出升级 (`poster_renderer.js`)**：彻底移除左下角笨拙中文模板文案，升级为极简杂志级 `ANTIGRAVITY // EDITION` 典藏版记；星海板块升级为 1:1 真实实名天体星图与认领榜，05 号卡片重塑为「算力世界树 × 里程碑」微缩实景画框，并新增海报工作室聚光入场动效。

### Changed
- **核心战力总览：输入 / 输出独立展示**：移除「吞吐」KPI 卡，改为独立「输入」卡（新输入 Token、日均/单轮输入、近 7 日环比、入出比、缓存命中、峰值单日），与「输出」卡并列；模块标题芯片同步由「吞吐」改为「输入」。
- **年度史诗战局重塑：星海算力星图（主战巨星 × 长尾星尘河）× 数学零裁切 × 一键巨幕模式**：彻底重构 `sphere_pile.js`，告别数百颗高反差小玻璃珠紧密堆叠带来的密集恐惧与顶框裁切问题——Top 30–36 场史诗主力战局化作居中排布的哑光柔雾天体行星（`#1` 主星佩戴倾斜双环并锚定视觉中心，行星间保留呼吸留白与微弱星轨连线），其余 280+ 场长尾对话化作沿星河曲线流动的半透明发光星尘微粒（全量支持悬停磁吸瞄准与单击联动曲线）；内置有界分离求解 + 精确包围盒归一化（数学级保障任意对话数量永不裁切）及右上角一键「巨幕 / 紧凑」切换与径向「引力波」脉冲交互，同步惠及 4K 横/竖版纪念海报。
- **「年度史诗战局」全景球体展柜 × 单一合并对话列表与 512k 水位统一**：移除「年度史诗战局」内部重复的 Top 10 列表，升级为 100% 全宽 2.5D 球体全景展柜并与下方「实时对话与 Token 曲线」无缝对接为单一对话列表双向联动模块（单击上方球体立即联动下方曲线与兜底说明，点击下方对话条目同步高亮并脉冲聚焦对应球体）；单一列表默认按「近期」展示且置顶标注「正在运行」，切至「按 Token」自动挂载 `#1`–`#12` 排名标与 `归档`/`已删` 生命周期徽标；Rust 后端与前端曲线统一上下文水位上限为 `512k`（彻底消除 `1.00M` 跳变）。
- **小窗口响应式排版优化**：为「代码语言生态窗」升级基于 `@container` 的多排生态展台自动折行与比例缩放，确保 `640px` / `520px` 窄侧栏下全部吉祥物完整展示、零横向截断；顶部浮动导航在 `<= 820px` 下自动切换双行布局，全部 9 个分段标签完整可见。
- **代码语言生态窗（代表动物/形象按占比缩放）**：将原本扁平的语言标签条重塑为沉浸式「代码语言生态窗」，内置 Python 蓝金蟒、JS 闪电犀牛、HTML 烈焰火隼、C# 翡翠兜虫、Kotlin Kodee、Rust Ferris 螃蟹、Go Gopher、Lua 星月兔等 20+ 种手绘矢量代表形象，体型随占比平滑放大并带轻呼吸微动效。
- **「心流续航与默契印记」深度重塑与信息架构精简**：移除与实时水位曲线重复的「算力稳态与长程窗口」冗余卡片，将「等效价值与缓存省费」升级为通栏双列全景卡；将「实作领域与高频源码」升级为「实作领域与主力项目战区」（展示领域光谱与 Top 5 项目工作区消耗，移除基础文件名列表）；彻底重构「心流续航与默契印记」为左侧深潜遥测仪表盘 + 四段深潜柱 + 详述提效双轨仪、右侧指挥口头禅气泡 × AI 人设诊断与 DNA 光谱剧场。
- **全栈 10×–100× 级深度性能优化（Rust 后端 + Chromium 渲染引擎）**：
  - **Rust 后端并行化与多级缓存**：`live_sessions.rs` 侧边栏缩略曲线改为多核 `std::thread::scope` 并行解析且跳过子代理全量重读，单次「按 Token」冷排从 `640.8ms` 降至 `102.5ms`（热命中 `1.76ms`）；`live_state.rs` 将 SQLite 读取与 `GetAllCascadeTrajectories` / `ListBackgroundTasks` 改为三路并发，冷启 `open_token_heatmap` 从 `707.6ms` 降至 `233.9ms`；`session_curve.rs` 新增精确曲线结果缓存与多核子代理并行加载，空闲/历史战局点击跳过多余 LS 探针，重复点击降至 `5.57ms`。
  - **前端零空载重排、局部热更与 60FPS 琉璃球引擎**：清除 154 个常驻 SVG 子节点无限动画与 `stroke-dashoffset` 60Hz 主线程死循环（装饰动效改为悬停按需激活、生态窗吉祥物接入 `IntersectionObserver` 离屏自动休眠、KPI 轮播离屏暂停），空载 4 秒主线程布局耗时从 `384.3ms` 骤降至 `7.6ms`（50× 降耗）、空载 CPU 占用下降 14.3×；新增 `.live-stage` 精准局部刷新与静默轮询指纹去重，战局 ⇄ 曲线切换 JS 耗时压缩至 `2.8ms`；将 2.5D 球体投影直接烘焙进 2× 离屏精灵缓存并增加小珠单次 `drawImage` 快路径，落球与滚动稳锁 60fps；新增 4K 海报与物理布局 LRU 缓存，重开/切色降至 `24.1ms`；`syncAllIndicators` 改为批量先读后写并开启 `contain: layout style` 与 `content-visibility: auto`，首屏渲染从 `910.4ms` 降至 `351.1ms`。
- **「每日模型元素算力展柜」（3D 元素实物比例展台 × 按天/按周切换）**：Rust 后端新增向后兼容 `BIN_VERSION = 2` 磁盘缓存（无缝保留全部已删历史对话）并在聚合输出中暴露精确按日模型消耗 `dailyModels`；前端新增 `element_artifacts.js`，为各模型量身手绘 10 款 3D 物理元素实物矢量图（`H` 液态氢晶球、`Ne` 霓虹氖气光管、`Ar` 氩弧离子安瓿、`AG` 量子指挥棱晶、`C` 曜石黑金刚石、`⚡` 高压闪电晶芯、`☀` 熔金日冕星晶、`✦` 玫瑰铜晶双锥等），按每日 Token 占比动态缩放实物尺寸并按「近 12 天 / 近 30 天 / 按周」展示，底部元素图鉴支持悬停与点击跨日联动高亮。
- **4K 纪念海报升级为全画布「星海宇宙背景 × 磨砂观测玻璃卡」**：将星海算力星图引擎抽离为共享全画布宇宙背景 `drawCosmicUniverseBackdrop`，把暗夜极光、黑金典藏与象牙白星图三套 4K 横/竖版海报的底图全面升级为数据驱动的深空银河星云、倾斜星盘经纬轨道、远景星环天体与模型色星尘河，并将全卡面升级为半透明磨砂观测玻璃材质（顶边柔光倒角 + 高对比度护眼留底），同时修复长周期排版与底部指标对齐。

## [3.6.0] - 2026-12-10

### Added & Changed
- **2.5D/3D 交互式圆球堆积与 4K 战绩海报升级**:
  - 新增 `sphere_pile.js` 物理堆积视觉模块与全分辨率 4K 收藏海报渲染，支持按工作领域展示对话能量分布与全历史对话覆盖。
- **全生命周期留存（活跃 / 归档 / 已删除对话完整统计）**:
  - Rust 后端新增 `classify_conv_lifecycle` 与 `transcript_cache_v11.bin` 磁盘缓存留存机制，已归档及彻底删除的历史对话仍保留在总 Token 与圆球堆积统计中。
- **丝滑弹簧微交互与排版升级**:
  - 全面升级 `motion.js` 弹簧物理动效、Tooltip 跟随、KPI 脉动及暗色/浅色视觉质感。

### Fixed & Refactored
- **插件 Logo 修复**: 恢复根目录 `assets/logo.svg` 并对齐 `plugin.json` 官方路径规范。
- **架构精简与零警告构建**: 清理 `domains.rs` / `metadata.rs` / `parser.rs` 中约 500 行旧版非类型化冗余函数，测试全面直连生产类型化路径；移除更新器与安装脚本中对私有 `RefreshMcpServers` RPC 的依赖，实现 0 编译警告。

## [3.5.1] - 2026-12-02

### Added & Changed
- **63 枚 10 阶收藏级勋章与陈列台升级**:
  - 扩充至 7 大维度 63 枚 10 阶勋章，补充每枚勋章的 `lore` 文案、`grind` / `peak` 属性标识、24 小时点亮网格与可点击直达战局/日期取证（`proof`）。
  - 支持在前端荣耀陈列台置顶最多 3 枚勋章（`pinnedBadges`）及记住各模块展开/折叠状态（`collapsedSections`），通过 `save_ui_prefs` 跨更新持久保存。

### Fixed
- **更新弹窗 Markdown 渲染与完整日志展示**:
  - 将更新日志容器由 `<pre>` 升级为结构化 Markdown 渲染器（分区徽标、嵌套列表、加粗、`<code>` 软换行与安全外链），优化 `extract_changelog_section` 按行完整边界提取并在手动「检查更新」时刷新缓存。
  - 移除 `frontend/scripts/build.mjs` 中会误删 `'\n'` 的后处理正则，修复打包产物将更新日志按单字符竖排拆行的问题。

## [3.5.0] - 2026-12-01

### Added
- **实时会话生命曲线驾驶舱（Live Cockpit）**:
  - 新增 `scripts/heatmap/{live_state,session_curve,curve_analytics,live_sessions}.py` 与前端 `live_cockpit.js` / `live_curve_chart.js`，支持运行中对话实时监控、7 维排序、诞生 0 点至当前生命周期曲线、缩放平移、拐点 Prompt 归因与多场叠加对比。
- **GitHub 版本检测、极光 `NEW` 新版徽标与自动热重载**:
  - 顶栏操作区新增轻量「检查更新」按钮；打开看板时基于 6 小时缓存静默检测 GitHub 仓库新版本（绝不阻塞首屏统计与对话加载）。
  - 存在新版本时，顶栏按钮自动升格为带渐变呼吸光晕的极光翡翠-青色 `NEW` 徽标，点击弹窗支持查看版本对比、更新摘要、`一键更新`（严格保留 `data/` 与 `node_modules/`）、`复制更新命令`与跳转 GitHub。
  - `apply_plugin_update` 与 `install.ps1` / `install.sh` 更新完成后自动触发 `RefreshMcpServers` 热重载，并通过 `applied_by_pid` / `BOOT_VERSION` 校验消除旧进程工具未注册与重载状态误报。
- **Modular Updater**: Added `scripts/heatmap/updater.py` (`check_plugin_update`, `apply_plugin_update`, `schedule_mcp_server_refresh`) and `frontend/src/components/update_modal.js`.

## [3.4.1] - 2026-11-30

### Added
- **Shareable Poster Install Command Banner**: Added a high-contrast monospace install bar (`agy plugin install https://github.com/LEFTX1/antigravity-token-heatmap` + prompt hint) across both `9:16` Portrait and `16:9` Landscape collector posters (`dark`, `light`, `gold`), allowing recipients to pass shared poster images directly to Antigravity for instant plugin installation.
- **Automated CI Workflow**: Enabled [`.github/workflows/ci.yml`](.github/workflows/ci.yml) running `py_compile`, frontend build verification, `ui/app.html` freshness diff check, and `pytest`.

## [3.4.0] - 2026-11-29

### Added
- **Gemini Reply Frequent Words & Style DNA (`aiPhrases`, `v9` cache)**:
  - Parses `PLANNER_RESPONSE` replies in local transcripts, strips fenced code blocks, inline code, URLs, and file paths via `clean_ai_reply_text()`, and tracks 16 curated bilingual AI expression rules (`直接 / 自动*`, `验证 / 检查 / 确认*`, `正在 / 让我 / 先看*`, `核心 / 关键 / 本质*`, `已完成 / 已修复*`, `抱歉 / 不好意思*`, etc.).
  - Computes Gemini formatting DNA metrics: total replies, average character length, bold (`**`), Markdown table, fenced code block, and apology percentages.
  - Supports custom AI reply `*` wildcard rules persisted via `prefs.json` (`customAiPhrases`) with memoized on-demand streaming scans.
  - Added right-column switcher (`我的指令` / `Gemini 回复`) in `#sec-autonomy` with Style DNA chips, violet-sky bars, and Markdown report integration.

## [3.3.0] - 2026-11-29

### Changed
- **Backend Modularization**: Split monolithic `scripts/heatmap_stats.py` into focused package modules under `scripts/heatmap/` (`constants`, `storage`, `metadata`, `parser`, `achievements`, `aggregator`, `__init__`, `__main__`).
- **Frontend Modularization & CSS Extraction**:
  - Extracted inline CSS out of build scripting into structured `frontend/styles/{tokens,layout,modules,modals}.css`, merged duplicate rules, and purged unused legacy classes.
  - Replaced `frontend/build_heatmap.mjs` with slim `frontend/scripts/build.mjs` enforcing zero CSS transform warnings.
  - Organized `frontend/src/` into `bridge/`, `utils/`, `visual/`, `components/`, and `main.js`.
- **Streamlined Autonomy & Wildcard UX (`#sec-autonomy`)**:
  - Unified `#sec-autonomy` into a direct side-by-side layout (left: pure-active single-prompt runtime metrics, 4-bucket distribution, `<30` vs `>=100` char prompt efficiency, diagnostic takeaway; right: custom `*` rules + bilingual built-in wildcard frequency list with inline add/delete controls).
  - Updated `stories_modal.js`, `poster_renderer.js`, and Markdown export to highlight the top wildcard command rule.
- **Repository Governance & CI**: Added `.editorconfig`, `.gitattributes`, `pyproject.toml`, `AGENTS.md`, `CONTRIBUTING.md`, GitHub Actions CI template (`docs/ci.example.yml`), and synthetic-fixture `pytest` suite (`tests/`).

### Removed
- Removed repetitive `最长纯活跃无人值守攻坚 Top 5` (`topRuns`) list and noisy `高频纯短句口头禅` (`topExact`) phrase pills from both backend (`v8` cache) and UI.
- Removed dead JS/CSS code (`fmtCompact`, unused CSS selectors) and `docs/preview-phrases.png`.

## [3.2.0] - 2026-11-27

### Added
- Bilingual wildcard prompt frequency tracker with user-defined `*` rules persisted in `prefs.json`.
- Subagent token rollup into parent conversations/projects and calibrated multi-signal session archetypes.
- Global `全周期 / 30天 / 7天` time-window filter preserving lifetime streaks, badges, and 7-day momentum deltas.

## [3.1.0] - 2026-11-26

### Added
- Sticky cockpit nav with passive scroll-spy, `Ctrl+K` Command Palette with lazy full-history inspection (`get_session_detail`), and 1-click Markdown report export.
- Factual context depth audit, API cache savings benchmark, error decomposition, and 7D rolling momentum comparison.

## [3.0.0] - 2026-11-25

### Added
- 54×10-tier collector medal hall, 6-slide Stories recap, 3-theme (Aurora/Ivory/Obsidian Gold) PNG poster studio with clipboard copy, and initial Antigravity MCP App server.
