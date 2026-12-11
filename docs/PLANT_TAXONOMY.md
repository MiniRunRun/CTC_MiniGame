# Plant Taxonomy 植物分类 (2026-12-06)

Status: **built** (`src/plant/taxonomy.ts`, panel section 00 Plant Type). Owner's answers: do all 10 classes, make
a preset for each, show class + needs to the player, and **blend the needs of the two closest classes in
proportion** (shares measured above the third-closest score, see DECISIONS.md). The Builder column below is the
state before this; all ⚠️ / ❌ shapes now exist (rosette, succulent, compound, 0 / 1 petals, bilateral, no flowers).

## 需求(owner, 2026-12-06)

1. 把植物分成种类(Plant taxonomy),每类有自己的形态特征和阳光、水分等需求。
2. 每个种类先做一个 Preset 预设。
3. 玩家造出来的花，按各部位的数值自动判断属于哪一类 → 得到这一类的阳光、水分需求和生存能力。

## 先说明一个取舍

真正的植物分类学(科 Family)是按**花、果实、种子的结构**分的
([KPU Plant Identification](https://kpu.pressbooks.pub/plant-identification/chapter/plant-family-characteristics/))。
同一个科里的植物，生长环境可能完全不同(菊科里既有沙漠植物也有湿地植物)。

所以这里的做法是:**挑选形态和生长环境都比较一致、玩家一眼能认出来的科**,每个科取"代表性成员"的需求。
需求数值是游戏用的 0–100 相对值，不是真实测量值。

另外，Raunkiær 生活型是按"休眠芽离地多高"来分的，和阳光、水分无关
([Raunkiær life-form](https://en.wikipedia.org/wiki/Raunki%C3%A6r_plant_life-form)),所以不拿它当主分类。

## 种类表(草案:10 类)

需求格式：最低 / 最适 / 最高(0–100)。**Builder** 一栏说明现有造花工具能不能做出它的样子。

| # | 科 Family | 例子 | 形态特征(用来自动判断) | 阳光 | 水分 | 抗风 | 其他能力 | Builder |
|---|---|---|---|---|---|---|---|---|
| 1 | **Cactaceae 仙人掌科** | 仙人掌、仙人球 | 茎极粗、肉质;**没有叶**(刺);单朵大花，花瓣多层 | 60/85/100 | 5/20/45 | 高 | 储水极强、怕涝 | ✅ 粗茎(最粗 50 mm)+ 叶数 0;刺以后加 |
| 2 | **Crassulaceae 景天科** | 多肉、石莲花 | 茎极短;**厚肉质叶，莲座排列**;小星形花成簇 | 50/75/95 | 10/25/50 | 中高 | 储水强、怕涝 | ⚠️ 需加"莲座"叶序和厚叶 |
| 3 | **Asteraceae 菊科** | 向日葵、雏菊 | **大圆盘花心 + 一圈多片舌状花瓣**(头状花序);互生叶;直立茎 | 50/75/95 | 30/50/75 | 中 | 生长快 | ✅ 现在的默认花就很像 |
| 4 | **Lamiaceae 唇形科** | 薰衣草、薄荷 | **方茎、对生叶**;小花沿茎排成**穗状** | 50/75/95 | 20/40/65 | 中高 | 较耐旱 | ✅ Spike + Opposite |
| 5 | **Rosaceae 蔷薇科** | 玫瑰、樱花 | **5 片花瓣 + 很多雄蕊**;锯齿叶、互生;茎较硬、常分枝 | 45/70/90 | 35/55/75 | 中 | 茎较坚韧 | ✅ 5 瓣 + Stamens + Serrated |
| 6 | **Liliaceae 百合科** | 百合、郁金香 | **细长带状叶**(平行脉);**6 片花被**大喇叭花;茎直立不分枝;球茎 | 40/65/90 | 30/50/70 | 中低 | 球茎储养分 | ✅ Slender 叶 + 6 瓣 |
| 7 | **Araceae 天南星科** | 龟背竹、马蹄莲、海芋 | **粗茎、巨大心形叶**;**一片佛焰苞包着柱状花心** | 10/35/60 | 50/70/90 | 低 | 耐阴、怕晒 | ⚠️ Heart 叶 + Column 花心 ✅;花瓣数最少是 3,需要允许 1 片 |
| 8 | **Poaceae 禾本科** | 草、小麦、芦苇 | **细长线形叶**;细而柔的茎;**没有明显花瓣**,小穗 | 50/80/100 | 20/45/70 | 很高 | 柔韧、随风弯曲 | ⚠️ 需"无花瓣"选项 |
| 9 | **Orchidaceae 兰科** | 蝴蝶兰 | 少数厚叶;**两侧对称花**(一片唇瓣不同) | 20/45/70 | 30/50/70 | 低 | 喜湿润空气 | ❌ 需新做两侧对称花 |
| 10 | **Ferns 蕨类**(不是一个科，是一大类) | 肾蕨 | **没有花**;羽状复叶(大叶分成很多小叶);茎很短 | 5/30/55 | 55/75/95 | 低 | 耐阴、孢子繁殖 | ❌ 需复叶 + 无花 |

> 你的例子"大茎大叶" → 对应 **7 天南星科**:粗茎、巨大叶片，喜阴、喜湿、不抗风。

**已加(2026-12-06,来自 owner 的植物清单，按科而不是按具体植物)**:

| # | 科 Family | 例子 | 形态特征 | 阳光 | 水分 | 抗风 | 其他能力 |
|---|---|---|---|---|---|---|---|
| 11 | **Solanaceae 茄科** | 辣椒、灯笼果、番茄 | 结浆果/辣椒形果、五瓣星形花、花药锥、分枝 | 55/80/100 | 35/55/75 | 45 | 结果实、喜温 |
| 12 | **Cucurbitaceae 葫芦科** | 西葫芦、黄瓜、南瓜 | 长瓜、大心形叶、黄色五裂喇叭花、匍匐 | 60/85/100 | 45/65/85 | 40 | 结大果、需水多、生长快 |
| 13 | **Brassicaceae 十字花科** | 羽衣甘蓝、油菜 | 十字形四瓣、叶丛(莲座)、总状花序 | 40/70/90 | 40/60/80 | 55 | 耐寒、叶可食 |
| 14 | **Asparagaceae 天门冬科** | 虎尾兰、龙舌兰 | 基生直立剑叶(厚)、穗状小花 | 15/50/90 | 10/30/55 | 60 | 耐阴、耐旱、叶厚硬 |

| 15 | **Lauraceae 樟科** | 牛油果、樟树 | 乔木(Tree)、椭圆革质叶、大核果、小花 | 50/75/95 | 40/55/75 | 50 | 木本、常绿、结大果 |
| 16 | **Moraceae 桑科** | 菠萝蜜、无花果 | 乔木、巨大果(≥20 cm)、大叶 | 60/85/100 | 50/70/90 | 40 | 木本、结巨大果、喜热 |
| 17 | **Arecaceae 棕榈科** | 椰子、蛇皮果 | 不分枝树干 + 顶生叶冠(Crown)、大羽状叶 | 55/80/100 | 40/60/80 | 75 | 木本、柔韧抗风、喜热 |
| 18 | **Musaceae 芭蕉科** (2026-12-10) | 香蕉、芭蕉 | Crown 结构 + 桨叶 (Paddle)、粗假茎、下垂果串 | 50/75/95 | 55/75/95 | 25 | 生长快、需水多、叶大易撕裂 |
| 19 | **Strelitziaceae 鹤望兰科** (2026-12-10) | 天堂鸟、旅人蕉 | Crown + 桨叶、两侧对称花、茎短、扇形二列 | 45/70/95 | 35/55/75 | 45 | 叶革质、花期长 |
| 20 | **Cycadaceae 苏铁科** (2026-12-10) | 苏铁 | 羽叶 (Frond)、粗短树干、球果无花瓣、Crown | 40/70/95 | 20/40/65 | 70 | 木本、耐旱、生长极慢 |
| 21 | **Cyatheaceae 桫椤科** (2026-12-10) | 桫椤、树蕨 | 羽叶 + 无花 + 树干 + 顶生叶冠 | 15/40/65 | 60/80/98 | 25 | 耐阴、孢子繁殖、喜湿 |

The four new families only score on the Crown structure or the Frond / Paddle leaf, which no plant had before, so
plants made before 2026-12-10 keep their family. Arecaceae also counts the Crown structure and Frond leaves (a
flowerless frond crown is a tree fern instead); its preset became the big Palm, and the old small palm stays as the
reference for the needs adjustment (`traitRef`), so older plants' needs are unchanged.

**还没做**:番杏科 Aizoaceae("外星多肉"、生石花)。生态瓶 / 多肉瓶不是科，是容器(环境)。

可以以后再加:睡莲科 Nymphaeaceae(漂浮叶，要水池)、桔梗科 Campanulaceae(钟状花)、松科(针叶)。

## 第 3 步：怎么从数值判断种类(建议做法)

1. 每个科有一组**形态特征范围**(上表"形态特征"一栏),例如天南星科：茎粗 ≥ 25 mm、叶长 ≥ 22 cm、叶形 = 心形、
   花瓣数 = 1、花心 = 柱状。
2. 把玩家的花的数值和每个科比一遍，每项特征有权重(花的结构权重最高，因为分类学就是看花)→ 得到每个科的
   **相似度 %**。
3. 显示最接近的一类，例如:"**天南星科 82%** · 次接近：百合科 41%"。
4. 需求 = 最接近那一类的需求，再按连续数值**微调**:叶面积越大 → 需水越多;叶越厚 / 茎越粗 → 越耐旱;
   茎越高越细 → 抗风越差。(这一步用到 PLANT_SYSTEM_REVIEW.md 里"结构决定功能"的部分。)

## 当时需要确认的问题(已回答：都做，按比例混合两类)

1. 这 10 类可以吗?要加、删、换哪些?
2. 相似度用"最接近的一类"(简单)还是"按比例混合两类的需求"(更细)?
3. 需求数值要不要在造花时显示给玩家?
4. 第一批 Preset 先做现有工具已经能做的 5 类(✅:仙人掌、菊、唇形、蔷薇、百合),⚠️ 和 ❌ 的等加了新形态再做——可以吗?
