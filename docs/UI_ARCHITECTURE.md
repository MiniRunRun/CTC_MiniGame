# 玩家端用户架构（重画 UI 用）

2026-12-13 按当前代码和运行中的游戏整理。按钮文字都是界面上的英文原文。只写玩家能看到的部分，作者工具（Builder / Lab / Digital / Motion）不在内。

`GARDEN_UX.md` 是 12 月 8 日的提案，已经和现状不同。**现状以这份为准。**

- 第 1–3 节：用户要做什么、怎么走。先看这里。
- 第 4–7 节：每个画面上必须有的东西，画图时当清单核对。
- 第 8 节：现在的架构问题，以及我建议的新分组。

---

## 1. 核心循环

**造花 → 布置花园 → 按 Grow 看它长 → 调整 → 再按 Grow**

玩家有两种身份：
- **设计师**（Construct、Editor）：决定一朵花长什么样。
- **园丁**（Garden）：决定花种在哪里、环境怎么样。环境决定花能长到什么程度。

时间平时是停的，只有按 Grow 才走。所以花园有两种节奏：**布置**（慢，玩家在动手）和**观看**（5–10 秒，玩家不操作）。UI 应该让这两种状态看起来明显不同。

## 2. 画面地图

```mermaid
flowchart LR
  T[Title] -->|点任意处| C[Construct<br/>我的花]
  C -->|Edit / 点中间的花| E[Editor<br/>造花]
  C -->|+ New flower → 选科| E
  C -->|Garden →| G[Garden<br/>植物园]
  E -->|Save Your Preset<br/>存好并拿在手上| G
  E -->|← Back| C
  E -->|Garden| G
  G -->|← Construct| C
  G -->|Your plants：✎| E
  G -->|Your plants：+| C
```

- 每次打开网页都从 Title 开始。
- Editor 的 ← Back 和 Garden 会先弹出询问：Save / Don't save / Cancel。
- 花和花园自动保存在这个浏览器里，没有账号。

## 3. 用户任务

| 任务 | 路径 | 现在几步 |
|---|---|---|
| 第一次进来，种出第一朵 | Title → Construct → Garden → 在地上拖 → Grow | 4 |
| 造一朵自己的花 | Construct → + New flower → 选科 → 改 → Save | 5 |
| 随机出一朵 | Editor → Mild / Medium / Wild → Randomizer → Save | 3 |
| 混种几种花 | Garden → Your plants → 点一种，Shift 点其他 → 拖 | 4 |
| 让花长得更好 | Sun / Water / Feed 刷 → Grow | 3 |
| 不满意，重来 | Reset → 改 → Grow | 3 |
| 留下作品 | Garden → Save → Gallery → 筛选、挑选 → Export | 4 |
| 清掉枯萎的残骸 | Clean → 拖 | 2 |

## 4. 画面内容

### 4.1 Title
大字 PHYTOPIA，每次随机 3 种我的植物绕着字母长。四角是小字：名字、三步（Construct、Plant、Grow）、正在长的植物、天数；下中 Click to start。整个画面是一个按钮。

### 4.2 Construct：我的花
一排 3D 的花，中间那朵最大。

| 元素 | 内容 / 行为 | 现在的位置 |
|---|---|---|
| 花的名字 | 左侧竖排大字：名字和科。中间那朵清晰，前后两朵虚焦。其他风格和窄屏在上中 | 左 |
| Garden → | 去花园，没有花时不可用 | 右上 |
| 3D 花列 | 拖：转中间的花。滚轮：换花。点中间：编辑。点旁边：换到它 | 中 |
| ◀ ▶ | 上一朵 / 下一朵，首尾相接。少于 2 朵时不可用 | 左右两侧 |
| ✎ Edit〔名字〕 | 进 Editor | 下 |
| + New flower | 打开一排植物缩略图（没有文字），选一个开始 | 下 |
| Duplicate | 复制一朵，名字加 copy | 下 |
| Delete | 弹出询问，删除后不能恢复 | 下 |
| 第几朵 / 共几朵 | 例如 2 / 16 | 下 |

### 4.3 Editor：造花
左边管**形状**，右边管**外观**，中间是 3D 花。鼠标停在花的某个部位会发亮，点一下就选中；点空白处选回整株。**选中哪个部位，左右两边的内容都跟着变。**

**上方**

| 元素 | 内容 |
|---|---|
| 视角块 | 拖动转视角 |
| Classification 抽屉 | 现成的花的缩略图。点一下整朵替换，之后出现 Undo |
| 名字 | 输入框 Name your Flower |
| 导航 | Back、Garden、Gallery、Tips。离开前先问要不要保存 |
| ☰ 菜单 | 同样的导航，加 Haze / Flat / Gloss |

**左：Plant Form**

| 区块 | 内容 |
|---|---|
| Parts | Whole、Leaves、Petals、Stem、Center、Buds、Fruit |
| Structure | Single、Branches、Spike、Cluster、None、Tree、Crown |
| Advanced | 选中部位的形状参数，见下表 |
| Keep | 随机时保留：Structure、Stem、Leaves、Flower |
| 随机形状 | Mild、Medium、Wild |

| 选中的部位 | 滑杆数 | 主要内容 |
|---|---|---|
| Whole | 约 6 | 高度、倾斜、叶数、叶大小、花大小（随 Structure 变） |
| Leaves | 15 | 10 种叶形（含手绘）、数量、排列、角度、姿态 |
| Petals | 5 | 4 种瓣形（含手绘）、数量、对称、层数、弯曲、展开 |
| Stem | 6 | 直 / 弯 / 螺旋、长、粗、倾斜、分枝 |
| Center | 14 | 类型、花心主体 10 种、雄蕊排列 13 种、花丝 10 种、花药 15 种、雌蕊 |
| Buds | 14 | 萼片、12 种花苞形（含手绘）、层叠 |
| Fruit | 6 | 数量、3 种果形、大小、弯曲、下垂、果壳 |

每个部位还有颜色和 Build（Smooth / Pieces / Fused）。

**右：Styling**

| 区块 | 内容 |
|---|---|
| Editing | 现在改的是整株还是哪个部位 |
| Variation（最上面，不随滚动） | How different（离现在多远）；Mix parts（各部位不同）、Whole plant（整株同一种）、选中的部位；Keep：Pattern、Color、Surface；Undo。下面 6 个随机结果，点一个就用，Six more 换一批 |
| Pattern | None、Noise、Wave、Cells、Veins；形状、Scale、Distortion、Detail，其余在 More；Shows as：Color、Bumps、Shine、Metal、Glow、Holes，可以同时开 |
| Color | 每个部位自由选色（色块或直接输入色号）；图案的颜色（1–4 个）；Solid / Gradient 和方向（图案没盖满颜色时）；Saturation、Contrast、Light map |
| Surface | Roughness、Metal、Clarity；More 里有另外 4 个光感滑杆、4 个边缘滑杆、Start from 8 种材质、Effects 6 种 |
| Drawing | 画风：Tone steps、Screen、Outline、Wobble，8 个起点。**作用于所有植物，不只这一朵** |
| Advanced | 只在选中部位时有：全部材质、花纹、第二材质和混合 |

**下方**：Save Your Preset（保存，然后直接进花园，花已拿在手上）。

### 4.4 Garden：植物园
中间是一块 8 × 8 米的白色花床。

**一直在的元素**

| 元素 | 内容 | 现在的位置 |
|---|---|---|
| 日期、标题、时间 | 真实的日期和时间，只是显示 | 上中 |
| 视角块 | 拖动转视角 | 左上 |
| 视角 | 3D、Top、Front、45°、Low | 左上 |
| Shapes / Hidden | 显示或隐藏摆的形状。有形状时才出现 | 左上 |
| 工具栏 | 4 组：Plant、Build、Care、Arrange，一次打开一组，见第 5 节。再点一次工具就放下 | 左 |
| Clear all | 在 Arrange 里。清空花园。变成 Sure?，3 秒内再点才执行 | 左 |
| Your plants | Haze：上方一条，一直在，放不下就横向滚动；Flat / Gloss：抽屉。点 = 拿在手上；Shift 点 = 混种；✎ 编辑；+ 新花 | 上中 / 左下 |
| Haze 工具条 | CARE（Sun Water Feed Wind Thin Clean）· PLANT（Brush Area Row）· BUILD（Path Ground Grass Objects Topiary Select）。点开后工具以圆泡泡冒出 | 下中 |
| Haze 圆盘 | 点往外拉变大。外圈 = 大小，中圈 = Spread / Strength / Density 等，内圈 = Seeds | 左下 |
| Haze Menu（三条杠，`PullMenu.tsx`） | 横向拉出，每项一个气泡，左边连到上方的横条：花园里是花的面板（窄屏往下），编辑器里是 Classification；花园里是 Construct、Gallery、Save、Tips，编辑器里是 Back、Garden、Gallery、Tips；开发时多外观切换和 Lab 链接 | 右上 |
| Species、Scene、Light | 三个侧面板，见下 | 右上 |
| 工具面板 | 当前工具的设置 | 右下 |
| Grow 条 | 见第 6 节 | 下中 |
| ← Construct | 回到我的花 | 左下 |
| 植物数 | Plants 24 / 200 · 12 seeds：只数长成的植物，种子另写，小苗和枯萎的不算；满了显示 Garden full，种子太多时显示 Press Grow to go on。只在 Seeds 面板里 | 右下 |

**侧面板**

| 面板 | 内容 |
|---|---|
| Species | 花园里有哪些种、各几株。选一种可改花瓣色、叶色、风格、材质，同种全部一起变。然后 Overwrite the flower 或 Save as a new flower |
| Scene | Plants can die 开 / 关；Drawing 画风（和 Editor 里是同一个） |
| Light | Soft / Cinema；Environment；Cinema 时多一个 Darkness |

### 4.5 所有画面共用
- **分步引导**（`Guide.tsx`）：Construct、编辑器、花园第一次进来时一步步指着讲，Next / Skip；开始过就算看过，第二次进来不再出现，菜单里的 Tips 可以再看。花园共 7 步：选花、撒种、圆盘、Care、Grow、视角、菜单；生长时先让开。旧外观的花园仍是一条提示，Got it 关掉。
- **?**：重新显示所有提示。Title 没有。
- **Haze / Flat / Gloss**：界面风格，默认 Haze。切换按钮只在本地开发时出现，正式网站固定 Haze。Haze 花园的布局见 4.4：所有面板连成一个白框（`PanelFrame.tsx`，Construct 和编辑器也用它；编辑器左右两栏保留自己的弧度：标签立在面板上，用细脖子相连）；上方植物条，Grow 挂在它下面，右上 Menu，左下 Brush 圆盘，下中工具条，右下面板；没有 Species / Scene / Light。
- **Builder、Lab、Digital、Motion**：作者工具的链接，只在本地开发时出现；正式网站上仍可用地址（#builder 等）打开。封面的参数在 #motion → Cover。

## 5. 花园工具

鼠标规则：**左键 = 使用工具，右键拖 = 转视角，滚轮 = 远近**。手上没有工具时，左键也是转视角。选中 Sun、Water、Feed、Wind 时，视角自动变成 Top，放下后转回来。

| 工具 | 在地上怎么用 | 面板设置 | 结果 |
|---|---|---|---|
| **Plant · Seeds** | 拖 = 撒种。Area：画一圈填满。Rows：拖出一行行 | Brush / Area / Rows、Size、Seeds、Spread、Grid、Mirror；Area 和 Rows 用 Spacing | 种下手上的花。Brush 种的是种子，要 Grow；Area 和 Rows 直接种下长好的植物 |
| **Build · Grass** | 拖 = 刷草，刷在旧草上就替换 | Density、Height、Size、颜色、Color all、Clear grass | 地被 |
| **Plant · Vines** | 从物件上开始拖，藤沿着它长。没有物件时是灰的 | Plant / Edit vines、Branches、Branch length、Wildness、Leaves、Flowers；选中后 Regrow、换花、Delete | 藤蔓 |
| **Path** | 拖 = 画路 | Draw / Erase、Width、Clear paths | 路上不长东西，路上原有的植物被清掉 |
| **Thin** | 拖 = 拔掉最弱的苗 | Size | 剩下的长得更大 |
| **Clean** | 拖 = 扫掉枯萎残骸 | Size | 活植物不受影响 |
| **Topiary** | 点 = 放造型；Draw：画一圈；拖 = 移动；点中 = 修改 | Sphere、Cube、Cone、Arch、Draw、Size、Height；选中后 Width、Depth、Height、Turn、Delete、Done；Clear shapes | 灌木长成这个形状 |
| **Select** | 拖过植物 = 选中，Shift = 加选 | 一株：名字、科、天数、寿命、根、健康状况。多株：数量。Remove、✕ | 查看或移除 |
| **Sun** | 拖 | More sun / Shade、Size、Strength、Clear sun | 光照 |
| **Water** | 拖 | Wetter / Drier / Channel / Rub out、Size、Strength、Clear water、Clear channels | 水分、水渠 |
| **Feed** | 拖 | Fertilize / Deplete、Size、Strength、Clear soil | 养分 |
| **Wind** | 拖，方向就是风向 | Blow / Calm、Size、Strength、Clear wind | 倾斜和摇摆 |
| **Ground** | 拖着刷 | Mound（Raise / Lower、Height）、Pebble（Density）、Size | 起伏和卵石 |
| **Objects** | 点 = 放；拖 = 连续放或画墙 | 见下 | 石头、墙、拱门 |

**Objects 的内容**
- 种类：Draw（拖出一条管子，可爬升到空中，放在最前）、Rock（One / Group of 3）、Wall、Pillar、Arch、Frame（Grid / Tower）。
- 材质：Plaster、Stone、Bronze、Glaze、Frosted、Coral、Terrazzo。
- Echo a flower：从花园里的一种花取颜色。Terrazzo 没有。
- Place / Edit：Edit 时点中一个，可改大小、高度、材质、颜色、方向，或删除。

## 6. Grow 条的状态

| 状态 | 显示 | 其他界面 |
|---|---|---|
| 没有可长的 | ▶ Grow（不可用） | 正常 |
| 有新种子 | ▶ Grow | 正常 |
| 正在长（5–10 秒） | Growing、进度条、Skip | 工具和面板变淡、不能点 |
| 长完 | ▶ Grow、Replay、Reset、Save | 正常 |
| 重播 | Replaying、进度条、Skip | 工具和面板变淡、不能点 |

- **Reset**：回到上一次 Grow 之前的样子。
- **Save**：园子里有植物就能存。透明背景 PNG（不含天空、地面、阴影、界面），进 Gallery。
- **Gallery**（花园右上角 Gallery →）：筛选 All / Starred / 按花；点图挑选；Clear、Delete、Export（一张 = PNG，多张 = ZIP；没挑 = 当前显示的全部）。图和花园只存在这个浏览器里。图上的 **Open garden** 回到那座花园（现在的花园会先自动存进 Gallery；2026-12-13 以前存的图没有花园）。
- **按钮（Haze）**：单独站着的按钮都是压进去的凹槽、字印在里面；只有面板、按钮组和滑条往外发光。
- **离开后**：离开花园（换页面、换标签、关掉）后它按真实时间自己慢慢长：开花约 1 – 1.5 天，开过会枯、落种，新长出来的有些和原来不同。Gallery 里每张图的花园也各自继续长，图片本身不变。
- **Gallery → Plants**：所有做过的植物，按轮廓自然排开，气泡沿轮廓包住、靠近处粘连，最里层亮、外圈灰，空隙之间拉着细丝，后面是会动的雾；旁边编号，字和其他 UI 一样；植物自己慢慢转，悬停时转快一点，名字跟着鼠标；点 = 进 Construct。暂时只有这个浏览器里的植物。 浅灰气泡的内侧边缘和植物的边缘都有浮雕，有的地方凸、有的地方凹（只在这一页，只在 Haze）。 全部植物准备好之前只显示 Loading n / 总数，然后一起淡入，没有生长动画。
- **CLEAR**（底部栏）：Brush、Plants、Grass、Ground、Objects、All；点一下变 Sure?，3 秒内再点才执行。
- 按 Grow 会放下工具、关掉侧面板和抽屉。

**每颗种子的四种结局**（由它所在位置的条件决定）：没发芽 · 长成苗后枯萎，残骸留在地上 · 一直是小苗 · 开花结果。

## 7. 容易漏画的状态

- [ ] Construct：一朵花都没有（No flowers yet）
- [ ] Construct：选科面板、删除询问
- [ ] Editor：整株 / 选中部位（右边多一个 Advanced）
- [ ] Editor：各部位数值不同时显示 Mixed
- [ ] Editor：离开前的保存询问
- [ ] Editor：Classification 打开 / 收起、Undo 出现
- [ ] Editor：手绘叶子、花瓣、花苞时的绘图板
- [ ] Garden：空花园、满 200 株（长成的）
- [ ] Garden：没选工具（没有面板）
- [ ] Garden：抽屉打开 / 收起、正在混种
- [ ] Garden：选中 0 株 / 1 株 / 多株
- [ ] Garden：选中形状、藤、造型后的面板
- [ ] Garden：侧面板和工具面板同时打开
- [ ] Garden：正在长、长完、重播
- [ ] 按钮：普通、悬停、选中、不可用
- [ ] 最矮的窗口（现在按 1280 × 800 检查）

## 8. 现在的问题和建议

### 8.1 问题

1. ~~花园工具平铺了 11 个~~ 已分成 4 组（12 月 13 日）。
2. **两个 Advanced 意思不同**：左边是形状，右边是材质。
3. **同一件事出现在几个地方**：Outline 有两处，在 Surface 和 Drawing 里；Drawing 在 Editor 和 Garden 里各有一份；Editor 的导航在 ☰ 里又重复一次。
4. **Drawing 放错了层级**：它改的是所有植物，却放在一朵花的面板里。
5. **Save Your Preset 名字不准**：它会直接离开 Editor 进花园。
6. ~~Vines 藏得太深~~ 现在一直列出，没有物件时是灰的，悬停有说明。
7. **植物数只在 Seeds 面板里看得到。**
8. **Select 没选中时只有一个标题**，没说怎么用。它的笔刷大小沿用上一个工具的，面板里也改不了。
9. **作者工具链接玩家看得到**，而且在花园里压在右下面板上。
10. **两套尺寸**：Editor 按 1728 × 1117 整体缩放，Construct 和 Garden 不缩放，同样的按钮在不同画面大小不一样。
11. **没有手机布局**：转视角要右键，混种要 Shift，触屏做不到。
12. **只有 Reset，没有撤销**。刷错一笔没法退回。
13. **Plants can die 容易误解**：关着时，Grow 里条件太差的苗照样会枯萎。
14. **改花不影响已种下的，但界面没说明**：在 Editor 里改好一朵花再保存，花园里已经种下的那些保持原样，只有之后新种的是新样子。作者 12 月 13 日定了就是这样，重画时要让玩家看得出来。

### 8.2 工具分组（已做，12 月 13 日）

花园工具收成 4 组，按玩家的目的分：

| 组 | 玩家在想 | 包含 |
|---|---|---|
| **Plant** | 种什么 | Seeds、Vines |
| **Build** | 场地长什么样 | Path、Ground（Mound、Pebble）、Grass、Objects（Draw、Rock、Wall、Pillar、Arch、Frame） |
| **Care** | 让它长好 | Sun、Water、Feed、Wind、Thin |
| **Arrange** | 整理 | Select、Topiary、Clean、Clear all |

其他（还没做）：
- **View** 合成一处：视角、Shapes / Hidden、Light、Drawing、Haze / Flat / Gloss。它们都只改看法，不改花园。
- **植物数**放到 Grow 旁边，一直看得到。
- **Editor 右边**按常用程度分三层：Looks 和颜色 → Surface 和 Pattern → 全部参数。
- **Save Your Preset** 改成 **Save & plant**。
- **触屏**：一指用工具，两指转视角；混种改成抽屉里的多选。

### 8.3 重画时可以放心改的

位置、分组、名字、外形都可以改。下面这些牵涉玩法，改之前先告诉我：
- 时间只在 Grow 时走
- 200 株上限（只算长成的；加上待长的种子最多 300）
- Grow 期间不能操作
- 左键用工具、右键转视角
- 选中部位时左右两边一起变

## Changing screens (2026-12-14)

Old screen fades out → "Loading" on the haze paper (the word only after 0.5 s) → the screen fades in, its panels 0.45 s later. Guides start once it stands. Grow shows "Getting ready" before "Growing".
