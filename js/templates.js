// ========== 模板中心：写作方法模板 ==========
// 说明：这里只收通用的写作方法论（三幕剧、英雄之旅、人物小传、世界观三层法等公共知识），
//       不收录任何具体作品的独创设定。所有卡片图标为自绘 SVG，界面不使用 Emoji。

var TPL_CATEGORIES = [
    { key: 'all', label: '全部' },
    { key: 'character', label: '人物' },
    { key: 'plot', label: '情节' },
    { key: 'world', label: '世界观' },
    { key: 'structure', label: '大纲结构' }
];

var TPL_CAT_LABEL = {
    character: '人物',
    plot: '情节',
    world: '世界观',
    structure: '大纲结构'
};

// 列表页当前分类（全部 / 人物 / 情节 / 世界观 / 大纲结构）
var tplActiveCategory = 'all';

var TPL_ICONS = {
    'three-act': '<rect x="3" y="4" width="18" height="16"/><path d="M9 4v16M15 4v16"/><path d="M5 8.5h2M11 15.5h2M17 11h2"/>',
    'hero-journey': '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5 15 12l-3 4.5L9 12z"/><path d="M3.5 12H6M18 12h2.5"/>',
    'four-beat': '<path d="M3 21h18"/><path d="M4 18V8h3.5v10"/><path d="M10.2 18v-7h3.5v7"/><path d="M16.5 18V4.5H20V18"/>',
    'persona': '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c1.4-3.6 4-5.4 7-5.4s5.6 1.8 7 5.4"/><path d="M4 5.5h2.5M17.5 5.5H20"/>',
    'five-relations': '<path d="M12 3.5 20 9.4 17 19H7L4 9.4z"/><circle cx="12" cy="12" r="2.2"/>',
    'villain': '<path d="M12 3 3 20.5h18z"/><path d="M12 8.5 6.6 18h10.8z"/><path d="M12 14l-1.9 3.4h3.8z"/>',
    'world-layers': '<ellipse cx="12" cy="6" rx="7.5" ry="2.8"/><path d="M4.5 6v6c0 1.55 3.36 2.8 7.5 2.8s7.5-1.25 7.5-2.8V6"/><path d="M4.5 12v6c0 1.55 3.36 2.8 7.5 2.8s7.5-1.25 7.5-2.8v-6"/>',
    'faction': '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="8.5" y="14" width="7" height="7"/><path d="M10 6.5h4M6.5 10.5v2.5h5M17.5 10.5V13h-5"/>',
    'mystery': '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/><path d="M8.5 11h5M11 8.5v5"/>',
    'pacing': '<path d="M3 17h4v-4h4v-4h4V5h6"/><path d="M3 21h18"/>',
    'doc': '<rect x="4" y="3" width="16" height="18"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    'close': '<path d="M5 5l14 14M19 5L5 19"/>'
};

// ========== 模板数据（原创 / 公共领域写作框架） ==========

var TEMPLATES = [
    {
        id: 'three-act',
        name: '三幕剧结构',
        cat: 'structure',
        icon: 'three-act',
        desc: '建置 25%、对抗 50%、结局 25%，最稳的商业叙事配比。',
        intro: '三幕剧来自舞台剧的基本分段：先把人物和处境摆清楚，再让冲突不断升级，最后用一次不可逆的选择收束。它的关键不是比例，而是每一幕结束都必须换掉主角的处境。',
        mind: {
            center: '三幕剧',
            branches: [
                { label: '第一幕 · 建置', children: ['日常世界', '激励事件', '拒绝与抉择'] },
                { label: '第二幕 · 对抗', children: ['试炼升级', '中点反转', '最暗时刻'] },
                { label: '第三幕 · 结局', children: ['最终对决', '代价与取舍', '新的日常'] }
            ]
        },
        sections: [
            {
                title: '第一幕 · 建置（约 25%）',
                items: [
                    '开场两章内交代三件事：主角靠什么活着、他以为自己要什么、他实际缺什么。',
                    '激励事件要打破日常——一条无法装作没看见的消息、一次意外、一个人的到来。',
                    '让主角先拒绝一次再上路，拒绝的理由就是他的人物说明书。'
                ]
            },
            {
                title: '第二幕 · 对抗（约 50%）',
                items: [
                    '前段：主角用旧方法应对新局面，屡屡得手，但代价逐次升高。',
                    '中点：一次反转把被动应对变成主动进攻，赌注从此不可撤回。',
                    '后段：盟友背离、旧伤暴露，主角失去他最自信的那项能力或身份。'
                ]
            },
            {
                title: '第三幕 · 结局（约 25%）',
                items: [
                    '最后一击必须用第二幕里付出代价换来的东西完成，不能靠天降外力。',
                    '写清胜负的账单：谁没回来、什么回不去了。',
                    '结尾给一个与开篇呼应的日常画面，让读者看见变化。'
                ]
            }
        ],
        characters: [
            { name: '主角（待命名）', role: '被卷进事件的人', want: '想回到原来的生活', arc: '从躲避到承担' },
            { name: '对手（待命名）', role: '逼主角成长的力量', want: '让主角接受他定义的秩序', arc: '从掌控到被自己定的规则反噬' },
            { name: '盟友（待命名）', role: '帮忙也收取代价的人', want: '完成自己的目的', arc: '从工具人到独立的人' }
        ],
        settings: [
            '主线时间跨度建议不超过一年，跨度越大越难维持张力',
            '关键地点控制在三个：起点、反复回到的试炼场、终局之地',
            '准备一条贯穿全书的具体线索（物件、承诺或债）'
        ]
    },
    {
        id: 'hero-journey',
        name: '英雄之旅十二阶段',
        cat: 'structure',
        icon: 'hero-journey',
        desc: '从平凡世界到带回灵药，适合成长型长篇的骨架。',
        intro: '英雄之旅是神话研究总结出的成长模型，十二个阶段可以拆分、合并、调序。它真正的内核只有一句：主角离开熟悉的地方，付出代价，带着能改变故乡的东西回去。',
        mind: {
            center: '英雄之旅',
            branches: [
                { label: '启程', children: ['平凡世界', '冒险召唤', '拒绝召唤', '遇见导师', '跨越门槛'] },
                { label: '试炼', children: ['试炼盟友敌人', '接近最深的洞'] },
                { label: '磨难', children: ['苦难折磨', '获得奖赏'] },
                { label: '回归', children: ['归途受阻', '复活考验', '带回灵药'] }
            ]
        },
        sections: [
            {
                title: '一 · 启程（全书前 20%）',
                items: [
                    '平凡世界：用三件小事让读者记住主角的日常与局限。',
                    '冒险召唤与拒绝召唤：机会先被他推开，推开的方式显示他的恐惧。',
                    '遇见导师与跨越门槛：导师只给工具和提醒，不给答案；门槛之后不再有回头路。'
                ]
            },
            {
                title: '二 · 试炼与磨难（40%—75%）',
                items: [
                    '每两章安排一次小组试炼，边打边认识新世界的规则。',
                    '盟友与敌人是一体两面：让盟友带着自己的目标加入，而不是当随从。',
                    '最深的洞：主角主动走进他最怕的地方，这是全书情绪最低点。'
                ]
            },
            {
                title: '三 · 回归（75% 之后）',
                items: [
                    '奖赏要有代价：拿到的东西同时也带走了他的一部分。',
                    '归途受阻让高潮提前发动，复活考验是一次「差一点失败」。',
                    '带回灵药：把在外部世界学到的东西还给故乡，故事才有闭环。'
                ]
            }
        ],
        characters: [
            { name: '英雄（待命名）', role: '从故乡被推出去的人', want: '证明自己不是废物', arc: '从赢得认可到主动放弃认可' },
            { name: '导师（待命名）', role: '给工具不给答案', want: '把自己未完成的事托付出去', arc: '从权威到退场' },
            { name: '阴影（待命名）', role: '英雄的另一种可能', want: '证明英雄走错了路', arc: '从镜像到必然的对手' }
        ],
        settings: [
            '世界规则：跨越门槛后旧常识失效，量化写明哪些能用、哪些不能用',
            '时间线：按「出发天数」推进，读者对距离感更清楚',
            '两个世界：平凡世界与冒险世界各留一处代表性场景，方便呼应'
        ]
    },
    {
        id: 'four-beat',
        name: '起承转合（东方四段式）',
        cat: 'structure',
        icon: 'four-beat',
        desc: '四段推进，适合单卷故事与网文章节循环。',
        intro: '起承转合是东亚传统的文章结构，用在小说里就是「铺、展、翻、收」。它比三幕剧更适合一段一段往上叠的中式叙事，尤其是每一卷都要自成循环的长篇。',
        mind: {
            center: '起承转合',
            branches: [
                { label: '起', children: ['场景落地', '人物亮相', '埋下问号'] },
                { label: '承', children: ['铺展关系', '积累筹码', '一次误判'] },
                { label: '转', children: ['突变翻转', '真相揭开', '立场倒转'] },
                { label: '合', children: ['收束因果', '留下余韵'] }
            ]
        },
        sections: [
            {
                title: '起 · 立景（15%—20%）',
                items: [
                    '先给画面再给背景：让人物在做事，读者自己读出他是谁。',
                    '交代这一卷要解决的「眼前问题」，不要提前介绍千里之外的大事。',
                    '至少埋两个问号，其中一个是读者能自己猜的，一个是猜不到的。'
                ]
            },
            {
                title: '承 · 铺展（35%—40%）',
                items: [
                    '关系网扩一圈：新角色出现必须带来新麻烦，而不是新名字。',
                    '让主角先赢一次小仗，积累筹码，也把读者的期待抬起来。',
                    '安排一次误判：主角按旧经验出手，撞在真正的规则上。'
                ]
            },
            {
                title: '转 · 翻转（25%—30%）',
                items: [
                    '翻转要翻在「认知」上：不是敌人变强，而是主角一直理解错了对手或自己。',
                    '把前面埋的两个问号至少回答一个，另一个升级成更大的问题。',
                    '立场倒转：原先的盟友站到对面，原先的敌人给出最诚实的一句提醒。'
                ]
            },
            {
                title: '合 · 收束（15%）',
                items: [
                    '把这一卷所有因果结清，不留悬空的承诺。',
                    '结尾留一个能直接接下一卷的开口，最好是一个具体动作而不是感叹。'
                ]
            }
        ],
        characters: [
            { name: '主角（待命名）', role: '承担这一卷问题的人', want: '把眼前的事办成', arc: '从照规矩办事到知道规矩为谁而定' },
            { name: '引路人（待命名）', role: '给出错误建议的前辈', want: '维持旧秩序', arc: '从可靠到可疑再到和解' }
        ],
        settings: [
            '一卷一循环：每卷走完起承转合，卷末必须兑现一个承诺',
            '时间刻度：卷内时间尽量连续，避免跳年',
            '一条反复出现的意象（季节、器物、口头禅）作为段的标记'
        ]
    },
    {
        id: 'persona-card',
        name: '人物小传卡',
        cat: 'character',
        icon: 'persona',
        desc: '八格填完，一个纸面人物就有了可写的血肉。',
        intro: '小传的作用不是给读者看，而是给作者自己看的：当你不确定他在这一章会怎么选时，翻回这张卡就能得到答案。建议每人一页，写完再开第一章。',
        mind: {
            center: '人物小传',
            branches: [
                { label: '外在', children: ['姓名年龄', '外貌标识', '出身来历'] },
                { label: '内在', children: ['想要什么', '害怕什么'] },
                { label: '暗面', children: ['秘密', '弱点'] },
                { label: '变化', children: ['弧光起点', '弧光终点'] }
            ]
        },
        sections: [
            {
                title: '一 · 外在信息（写给读者）',
                items: [
                    '姓名与年龄：名字最好能读出家庭阶层或父母的期待。',
                    '外貌只写三个可复用的标识（走路姿势、手上的旧伤、说话语速），别写全身照。',
                    '出身与现状：他现在的处境与他出生时的地方差多远，落差就是故事动力。'
                ]
            },
            {
                title: '二 · 内在驱动（决定他怎么选）',
                items: [
                    '欲望（want）：他嘴上说想要的、能推动情节的具体目标。',
                    '需求（need）：他真正缺的、往往自己不肯承认的东西。',
                    '恐惧：一旦被触碰就会失控的那根弦，是冲突最好用的开关。'
                ]
            },
            {
                title: '三 · 秘密与弱点（留给高潮）',
                items: [
                    '一个秘密：被别人知道会毁掉他现在的身份。',
                    '一个弱点：可以被对手反复利用，但不能是低智商。',
                    '一条底线：他绝不会做的事——高潮时让他不得不做，就是最大的转折。'
                ]
            },
            {
                title: '四 · 弧光（全书方向）',
                items: [
                    '起点信念：他相信世界是怎样运转的（一句陈述句）。',
                    '终点信念：故事结束时他改信的那句（与起点恰好对立）。',
                    '中间至少三次动摇，每次由一件具体事件触发。'
                ]
            }
        ],
        characters: [
            { name: '（女主）待命名', role: '身份标签：职业 + 家庭角色', want: '想守住的一个人或一件事', arc: '从依附他人判断到自建判断' },
            { name: '（男主）待命名', role: '身份标签：被期待的那一个', want: '想证明的事', arc: '从赢给别人看到赢给自己看' },
            { name: '（反派）待命名', role: '身份标签：规则的执行者', want: '让别人也遵守他受过的规矩', arc: '从冷静到失控' }
        ],
        settings: [
            '每人一页纸，超出就说明设定冗余',
            '配角只写三个字段：想要什么、怕什么、会怎么背叛',
            '弧光终点必须能在最后一章用行为演出来，不能靠旁白总结'
        ]
    },
    {
        id: 'five-relations',
        name: '五角关系群像',
        cat: 'character',
        icon: 'five-relations',
        desc: '主角—对手—盟友—导师—爱人，五个位置撑起群像。',
        intro: '群像不是人多，而是每个重要角色都占据一个不可替代的关系位。五角模型的价值在于：任何一场戏，你都能说出它在考验哪条关系。',
        mind: {
            center: '五角关系',
            branches: [
                { label: '主角', children: ['欲望', '底线'] },
                { label: '对手', children: ['正面对抗', '镜像可能'] },
                { label: '盟友', children: ['互补能力', '独立目的'] },
                { label: '导师', children: ['给方法', '有代价'] },
                { label: '爱人', children: ['软肋', '另一种活法'] }
            ]
        },
        sections: [
            {
                title: '五个位置各管一件事',
                items: [
                    '主角：承担选择，其他角色都通过他产生意义。',
                    '对手：提供压力，最好是主角若走错一步就会变成的样子。',
                    '盟友：补足主角做不到的事，同时有自己的账要算。',
                    '导师：给方法和边界，但必须缺席于最后一战。',
                    '爱人：让主角暴露软肋，也代表另一种可选的活法。'
                ]
            },
            {
                title: '关系必须双向',
                items: [
                    '每条关系写两个方向：他需要对方什么 / 对方需要他什么。',
                    '任何一条单向关系，都是后期可以翻转的伏笔。',
                    '至少让两位配角之间也有独立关系，否则群像会塌成星形。'
                ]
            },
            {
                title: '关系推进节奏',
                items: [
                    '第一卷建立位置，第二卷打乱位置（盟友变对手、导师失信）。',
                    '每次位置变化都要有一场戏作为凭证，不能只在设定里改。',
                    '结局前让五条关系同时承压，读者才会觉得高潮是整体的。'
                ]
            }
        ],
        characters: [
            { name: '主角', role: '关系网的中心', want: '推动主线目标', arc: '学会依靠别人也承担后果' },
            { name: '对手', role: '压力来源', want: '让主角承认他的规则', arc: '从自信到被自己的规则判决' },
            { name: '盟友', role: '能力互补者', want: '自己的私事', arc: '从跟随到并肩' },
            { name: '导师', role: '方法与边界', want: '弥补旧遗憾', arc: '从权威到退场' },
            { name: '爱人', role: '软肋与另一种活法', want: '被平等对待', arc: '从被保护到共同承担' }
        ],
        settings: [
            '势力关系：主角阵营 / 对手阵营之间留一个可摇摆的中立方',
            '时间线：每条关系标注「结识、考验、决裂/和解」三个节点',
            '世界规则：让某条关系受规则保护或禁止（师徒、血脉、契约）'
        ]
    },
    {
        id: 'villain-three-layers',
        name: '反派三层动机',
        cat: 'character',
        icon: 'villain',
        desc: '表面目的、真实诉求、创伤根源，三层写完反派就立住了。',
        intro: '写得浅的反派只有第一层。三层动机让你既能给他合理的行动逻辑，又能让读者在最后一刻理解他，甚至短暂地同意他。',
        mind: {
            center: '反派三层',
            branches: [
                { label: '表面目的', children: ['可被看见', '推动情节'] },
                { label: '真实诉求', children: ['安全感', '被承认'] },
                { label: '创伤根源', children: ['一件旧事', '一句旧话'] },
                { label: '行为逻辑', children: ['手段偏好', '绝不会做'] }
            ]
        },
        sections: [
            {
                title: '第一层 · 表面目的（读者先看到）',
                items: [
                    '必须是具体可执行的目标：抢一件东西、毁掉一个名声、守住一块地。',
                    '这一层负责推动情节，让读者在前半本有明确的对抗对象。',
                    '给他一套自成逻辑的说辞，能在公开场合讲得通。'
                ]
            },
            {
                title: '第二层 · 真实诉求（读者后来才懂）',
                items: [
                    '表面目的的下面通常是两种东西：安全感，或被承认。',
                    '把诉求写成一个句子：「只要 X，就没人能再 Y 我」。',
                    '这一层决定他在关键节点会放弃什么、不会放弃什么。'
                ]
            },
            {
                title: '第三层 · 创伤根源（只给一次，不要反复解释）',
                items: [
                    '一件具体的旧事：时间、地点、在场的人，越具体越可信。',
                    '一句被人说过的话，成为他后来所有行为的模板。',
                    '全书只安排一次正面揭示，其余时间靠行为和细节暗示。'
                ]
            },
            {
                title: '行为逻辑：让手段与动机自洽',
                items: [
                    '手段偏好：他解决问题永远先走同一条路（交易、威胁、程序、暴力择一）。',
                    '一条绝不会做的事：这条底线让他在某些局面下被迫绕路，制造破绽。',
                    '失败方式：最后一击必须打在他的诉求上，而不是打在他的战斗力上。'
                ]
            }
        ],
        characters: [
            { name: '（男频反派）待命名', role: '资源与秩序的既得者', want: '维持自己定义的秩序', arc: '从从容到被迫亲自下场' },
            { name: '（女频反派）待命名', role: '情感关系的竞争者', want: '被选中、被承认', arc: '从体面到自毁式反击' },
            { name: '（好人阵营的坏人）待命名', role: '以善意之名伤人的人', want: '证明自己是对的', arc: '从自我感动到被事实击穿' }
        ],
        settings: [
            '世界规则：反派必须在规则内行动，破坏规则要有代价',
            '势力：给反派一个可失去的东西（职位、家族、名声）',
            '时间线：创伤事件的发生年份要早于主线至少十年'
        ]
    },
    {
        id: 'world-three-layers',
        name: '世界观三层法',
        cat: 'world',
        icon: 'world-layers',
        desc: '自然层、社会层、超自然层，三层写完世界就能自己运转。',
        intro: '世界观最容易犯的错是从「力量体系」开始写。三层法要求先写自然与社会，再写超自然——这样设定才会约束人物，而不是只为打架服务。',
        mind: {
            center: '世界观三层',
            branches: [
                { label: '自然层', children: ['地理气候', '资源物产', '交通距离'] },
                { label: '社会层', children: ['权力结构', '生计与阶层', '规矩与禁忌'] },
                { label: '超自然层', children: ['力量来源', '代价与限制', '谁在管理'] },
                { label: '接口', children: ['三层如何互相影响'] }
            ]
        },
        sections: [
            {
                title: '第一层 · 自然层（决定人怎么活）',
                items: [
                    '地理与气候：一条河、一道山脉就能解释战争与迁徙。',
                    '资源与物产：稀缺物是什么，谁控制它，价格怎么变。',
                    '交通与距离：写清从 A 到 B 要走几天，读者的紧张感才有依据。'
                ]
            },
            {
                title: '第二层 · 社会层（决定人怎么想）',
                items: [
                    '权力结构：名义上的掌权者与实际掌权者分别是谁。',
                    '生计与阶层：普通人靠什么吃饭，向上流动的唯一通道是什么。',
                    '规矩与禁忌：什么话不能公开说，什么事做了要被逐出。'
                ]
            },
            {
                title: '第三层 · 超自然层（决定故事能发生什么）',
                items: [
                    '力量来源要唯一：一本书只解释一次来源，之后不再加设定。',
                    '代价与限制比威力重要：越强的能力配越硬的限制。',
                    '管理者：谁在分配、登记、惩罚，这决定主角为何不能随便用。'
                ]
            },
            {
                title: '接口 · 三层互相咬合',
                items: [
                    '至少写三条「因为自然层，所以社会层如此」的因果链。',
                    '至少写两条「超自然层如何改变了经济或权力」的例子。',
                    '凡是读者可能追问的地方，先给一个短答案，别留空白。'
                ]
            }
        ],
        characters: [
            { name: '本地人（待命名）', role: '熟悉规则的人', want: '在规则里活得更好', arc: '从顺从规则到质疑规则' },
            { name: '外来者（待命名）', role: '不懂规则的人', want: '达成自己的目的', arc: '从利用漏洞到承担后果' }
        ],
        settings: [
            '自然层：气候带、主要地形、一处天然边界',
            '社会层：三个阶层、两种通货（钱与信誉）、一条禁忌',
            '超自然层：一个力量来源、三条限制、一个管理机构',
            '时间线：写清「上一个时代」发生了什么，为何现在是现在'
        ]
    },
    {
        id: 'faction-sheet',
        name: '势力与组织设定',
        cat: 'world',
        icon: 'faction',
        desc: '宗旨、资源、层级、冲突四栏，写出会自己动的组织。',
        intro: '组织不是背景板。一个能推动情节的势力，必须有自己的目标、自己的资源、自己的内部矛盾——这样它才会在主角不在场时也做事。',
        mind: {
            center: '势力设定',
            branches: [
                { label: '宗旨', children: ['公开口号', '真实目的'] },
                { label: '资源', children: ['钱与人', '情报与地盘'] },
                { label: '层级', children: ['决策者', '执行者', '边缘人'] },
                { label: '冲突', children: ['外部对手', '内部裂痕'] }
            ]
        },
        sections: [
            {
                title: '一 · 宗旨：公开的与真实的',
                items: [
                    '公开口号要短到能刷在墙上，且听起来正当。',
                    '真实目的写一句：这个组织真正在维护谁的利益。',
                    '两者之间的差距，就是组织内部所有虚伪与妥协的来源。'
                ]
            },
            {
                title: '二 · 资源：它凭什么让别人听话',
                items: [
                    '钱与人：经费从哪来，编制有多少，养得起多少打手。',
                    '情报与地盘：它知道什么别人不知道的，控制哪条通道。',
                    '稀缺资源一项就够，但要写清「谁断它就活不下去」。'
                ]
            },
            {
                title: '三 · 层级：从决策到执行',
                items: [
                    '决策者一到两人，写清他的判断偏好与信息盲区。',
                    '执行者三到五人，其中至少一人有自己的算盘。',
                    '边缘人：被组织使用又被排除的人，最容易成为主角的入口。'
                ]
            },
            {
                title: '四 · 冲突：让组织自己动起来',
                items: [
                    '外部对手：另一个势力，双方争夺同一稀缺资源。',
                    '内部裂痕：新老派系、理念分歧、继承之争，任选其一。',
                    '给组织安排一次「主角不在场时的行动」，让读者感到它是活的。'
                ]
            }
        ],
        characters: [
            { name: '首领（待命名）', role: '决策者', want: '把组织延续下去', arc: '从理性到为延续不惜代价' },
            { name: '执行者（待命名）', role: '中层办事人', want: '往上爬或保住位置', arc: '从服从到私下交易' },
            { name: '边缘人（待命名）', role: '被组织用过的弃子', want: '讨回一个说法', arc: '从怨恨到成为关键证人' }
        ],
        settings: [
            '世界规则：组织受哪条法规或行规约束',
            '势力地图：本势力与另外两个势力的关系（合作 / 中立 / 敌对）',
            '时间线：组织成立年份与一次重大失败，作为内部裂痕的由来'
        ]
    },
    {
        id: 'mystery-taxonomy',
        name: '悬疑诡计类型学',
        cat: 'plot',
        icon: 'mystery',
        desc: '十类通用诡计归类，用来搭谜面而不是抄桥段。',
        intro: '诡计分类是推理文学的公共术语，属于类型学工具，不含任何具体作品的情节。用法：先选题型组合，再倒推线索，最后检查公平性。',
        mind: {
            center: '诡计类型',
            branches: [
                { label: '空间类', children: ['密室', '不可能出入'] },
                { label: '身份类', children: ['替换', '双胞胎/顶替'] },
                { label: '时间类', children: ['时刻错觉', '顺序错置'] },
                { label: '叙述类', children: ['不可靠叙述', '信息省略'] },
                { label: '证物类', children: ['物证伪造', '证词共谋'] },
                { label: '心理类', children: ['盲点', '多重解答'] }
            ]
        },
        sections: [
            {
                title: '空间类：把「进不去、出不来」变成谜面',
                items: [
                    '密室：先确定门锁机制，再确定凶手离开的方式，最后才写发现现场的人。',
                    '不可能出入：高塔、雪地脚印、监视下的房间，核心是让读者先接受一个物理前提。'
                ]
            },
            {
                title: '身份类：谁是谁',
                items: [
                    '身份替换：两个角色的可识别特征（伤疤、口音、习惯）必须提前交代。',
                    '顶替与共谋：让至少一个配角知道真相，才有后期翻盘的证据链。'
                ]
            },
            {
                title: '时间类：读者以为的顺序',
                items: [
                    '时刻错觉：把所有时间证据做成「可以被人为调整」的东西（钟、录音、公告）。',
                    '顺序错置：用两条时间线交替叙述，靠一个具体物件让读者误判先后。'
                ]
            },
            {
                title: '叙述类与证物类',
                items: [
                    '不可靠叙述：叙述者不说谎，只选择不说——公平性靠「他确实看到过」来保证。',
                    '物证伪造：伪造的东西一定有制作痕迹，痕迹就是破案钥匙。',
                    '证词共谋：多人一致的证词，破口在于他们无法统一某个细节。'
                ]
            },
            {
                title: '心理类与多重解答',
                items: [
                    '盲点：所有人都忽略的地方（最显眼的位置、最不可能的人）。',
                    '多重解答：至少准备两个都能自圆其说的解释，用新证据依次否定。',
                    '公平性检查：真相所需的线索必须在揭晓前全部出现过，且被明确写出。'
                ]
            }
        ],
        characters: [
            { name: '侦探位（待命名）', role: '信息整合者', want: '把碎片拼成因果', arc: '从自信推理到承认自己也会误判' },
            { name: '嫌疑人（待命名）', role: '最合理的替罪者', want: '隐瞒另一件无关的丑事', arc: '从可疑到被排除' },
            { name: '真凶（待命名）', role: '最早出场的人', want: '让一件旧事永远沉下去', arc: '从从容到被细节击穿' }
        ],
        settings: [
            '时间线：案发前后各 24 小时的分钟级记录，是推理的骨架',
            '空间：绘制现场平面图，标出所有视线与出入口',
            '规则：明确本书是否允许超自然解释，一旦允许必须提前声明'
        ]
    },
    {
        id: 'leveling-pace',
        name: '升级流节奏表',
        cat: 'plot',
        icon: 'pacing',
        desc: '每 20 万字一个阶段，六段推进，避免中期失速。',
        intro: '升级流的读者要的是稳定兑现：每隔一段就有一次可感知的变强，并且每次变强都换掉一批对手。把 20 万字当成一个阶段来规划，节奏就不容易崩。',
        mind: {
            center: '20 万字一阶段',
            branches: [
                { label: '起步', children: ['获得底牌', '第一个对手'] },
                { label: '立足', children: ['小圈子立足', '第一次公开亮相'] },
                { label: '扩张', children: ['跨区域', '换对手层级'] },
                { label: '瓶颈', children: ['资源枯竭', '旧方法失效'] },
                { label: '破局', children: ['新规则/新伙伴', '代价交换'] },
                { label: '登顶', children: ['阶段结算', '开下一阶段'] }
            ]
        },
        sections: [
            {
                title: '第 1 段（0—20 万字）· 起步与立足',
                items: [
                    '前三章给出底牌：一个别人没有的能力或信息差，并明确它的限制。',
                    '第一个对手只比主角强一点，用智力而不是运气赢下来。',
                    '在 10 万字左右完成一次公开亮相，让更大的世界注意到他。'
                ]
            },
            {
                title: '第 2 段（20—40 万字）· 扩张与换对手',
                items: [
                    '地图扩一圈，规则也随之升级：上一阶段的王牌在新地图只是入场券。',
                    '每换一次对手层级，就让旧盟友变成新麻烦，避免人物被搁置。',
                    '阶段末安排一次失败，失败必须由主角的性格造成，而不是敌人开挂。'
                ]
            },
            {
                title: '第 3—4 段（40—80 万字）· 瓶颈与破局',
                items: [
                    '瓶颈期写法：资源枯竭 + 旧方法失效，两件事同时发生。',
                    '破局靠交换而非获得：拿到新力量的同时失去一样重要的东西。',
                    '每隔 5 万字给一次可量化的小提升（境界、排名、权限），让读者有刻度。'
                ]
            },
            {
                title: '第 5 段之后 · 登顶与结算',
                items: [
                    '阶段结算：把这一阶段的对手、恩怨、承诺全部清账。',
                    '保留一条未解的旧线索作为下一阶段的引信。',
                    '主角的目标要随实力上升而改写，否则会沦为一台刷副本的机器。'
                ]
            }
        ],
        characters: [
            { name: '主角（待命名）', role: '底牌持有者', want: '活下去并往上走', arc: '从为活着变强到为某个人变强' },
            { name: '阶段反派（待命名）', role: '当前地图的既得利益者', want: '阻止新人改写分配', arc: '从俯视到被取代' },
            { name: '伙伴（待命名）', role: '同阶段同行者', want: '自己的路', arc: '从并肩到分道' }
        ],
        settings: [
            '力量体系：只写三条硬规则，其余留给剧情解释',
            '资源经济：写清货币与稀缺物，升级才有价格感',
            '时间线：每个阶段标注起止章节与主角的实力刻度'
        ]
    }
];

// ========== 基础工具 ==========

function tplEscape(text) {
    return String(text == null ? '' : text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function tplIconSvg(name, cls) {
    var body = TPL_ICONS[name] || TPL_ICONS.doc;
    return '<svg class="tpl-icon' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" ' +
        'stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" ' +
        'aria-hidden="true" focusable="false">' + body + '</svg>';
}

function tplGetById(id) {
    for (var i = 0; i < TEMPLATES.length; i++) {
        if (TEMPLATES[i].id === id) return TEMPLATES[i];
    }
    return null;
}

// ========== 模板列表页 ==========

function renderTemplatesPage() {
    var container = document.getElementById('templatesContainer');
    if (!container) return;

    var counts = { all: TEMPLATES.length };
    TEMPLATES.forEach(function (t) {
        counts[t.cat] = (counts[t.cat] || 0) + 1;
    });

    var filters = TPL_CATEGORIES.map(function (c) {
        var active = c.key === tplActiveCategory ? ' active' : '';
        return '<button type="button" class="tpl-filter' + active + '" data-cat="' + c.key + '">' +
            tplEscape(c.label) +
            '<span class="tpl-filter-count">' + (counts[c.key] || 0) + '</span></button>';
    }).join('');

    container.innerHTML = '<div class="tpl-page">' +
        '<div class="tpl-page-head">' +
        '<h2 class="tpl-page-title">模板</h2>' +
        '<p class="tpl-page-desc">通用写作框架，点开看思维导图与结构说明，可一键追加到当前书的大纲。内容为公共领域写作方法论，不含任何具体作品的独创设定。</p>' +
        '</div>' +
        '<div class="tpl-filters" id="tplFilters">' + filters + '</div>' +
        '<div class="tpl-grid" id="tplGrid"></div>' +
        '</div>';

    var filterBar = document.getElementById('tplFilters');
    if (filterBar) {
        filterBar.onclick = function (e) {
            var btn = e.target && e.target.closest ? e.target.closest('.tpl-filter') : null;
            if (!btn) return;
            tplActiveCategory = btn.getAttribute('data-cat') || 'all';
            var all = filterBar.querySelectorAll('.tpl-filter');
            for (var i = 0; i < all.length; i++) {
                all[i].classList.toggle('active', all[i] === btn);
            }
            renderTplGrid();
        };
    }

    renderTplGrid();
}

function renderTplGrid() {
    var grid = document.getElementById('tplGrid');
    if (!grid) return;

    var list = TEMPLATES.filter(function (t) {
        return tplActiveCategory === 'all' || t.cat === tplActiveCategory;
    });

    if (!list.length) {
        grid.innerHTML = '<div class="tpl-empty">这个分类下还没有模板。</div>';
        return;
    }

    grid.innerHTML = list.map(function (t) {
        return '<article class="tpl-card" data-tpl="' + t.id + '" tabindex="0" role="button">' +
            '<div class="tpl-card-icon">' + tplIconSvg(t.icon) + '</div>' +
            '<h3 class="tpl-card-title">' + tplEscape(t.name) + '</h3>' +
            '<p class="tpl-card-desc">' + tplEscape(t.desc) + '</p>' +
            '<div class="tpl-card-foot">' +
            '<span class="tpl-card-cat">' + tplEscape(TPL_CAT_LABEL[t.cat] || t.cat) + '</span>' +
            '<button type="button" class="tpl-card-btn" data-tpl="' + t.id + '">查看</button>' +
            '</div></article>';
    }).join('');

    grid.onclick = function (e) {
        var card = e.target && e.target.closest ? e.target.closest('[data-tpl]') : null;
        if (!card) return;
        openTemplatePanel(card.getAttribute('data-tpl'));
    };
    grid.onkeydown = function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        var card = e.target && e.target.closest ? e.target.closest('.tpl-card') : null;
        if (!card) return;
        e.preventDefault();
        openTemplatePanel(card.getAttribute('data-tpl'));
    };
}

// ========== 模板详情大面板 ==========

var tplPanelTemplateId = null;
var tplMindResizeBound = false;

function tplMindSvgMarkup() {
    return '<svg id="tplMindSvg" class="tpl-mind-svg" xmlns="http://www.w3.org/2000/svg"></svg>';
}

function openTemplatePanel(id) {
    var tpl = tplGetById(id);
    if (!tpl) return;
    closeTemplatePanel();

    tplPanelTemplateId = id;

    var sectionsHtml = tpl.sections.map(function (sec) {
        return '<div class="tpl-section">' +
            '<div class="tpl-section-title">' + tplEscape(sec.title) + '</div>' +
            '<ul class="tpl-section-list">' +
            sec.items.map(function (item) { return '<li>' + tplEscape(item) + '</li>'; }).join('') +
            '</ul></div>';
    }).join('');

    var charHtml = tpl.characters.map(function (c) {
        return '<div class="tpl-person">' +
            '<div class="tpl-person-name">' + tplEscape(c.name) + '</div>' +
            '<div class="tpl-person-row"><span class="tpl-person-key">身份</span><span class="tpl-person-val">' + tplEscape(c.role) + '</span></div>' +
            '<div class="tpl-person-row"><span class="tpl-person-key">动机</span><span class="tpl-person-val">' + tplEscape(c.want) + '</span></div>' +
            '<div class="tpl-person-row"><span class="tpl-person-key">弧光</span><span class="tpl-person-val">' + tplEscape(c.arc) + '</span></div>' +
            '</div>';
    }).join('');

    var settingHtml = tpl.settings.map(function (s) {
        return '<div class="tpl-setting">' + tplEscape(s) + '</div>';
    }).join('');

    var html = '<div class="tpl-backdrop" id="tplBackdrop"></div>' +
        '<div class="tpl-panel" id="tplPanel" role="dialog" aria-modal="true" aria-label="' + tplEscape(tpl.name) + '">' +
        '<div class="tpl-head">' +
        '<div class="tpl-head-main">' +
        '<span class="tpl-head-icon">' + tplIconSvg(tpl.icon) + '</span>' +
        '<span class="tpl-title">' + tplEscape(tpl.name) + '</span>' +
        '<span class="tpl-tag">' + tplEscape(TPL_CAT_LABEL[tpl.cat] || tpl.cat) + '</span>' +
        '</div>' +
        '<button type="button" class="tpl-close" id="tplCloseBtn" title="关闭">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true">' + TPL_ICONS.close + '</svg>' +
        '</button>' +
        '</div>' +
        '<div class="tpl-cols">' +
        '<section class="tpl-col tpl-col-mind">' +
        '<div class="tpl-col-head"><span>思维导图</span><span class="tpl-col-note">中心 → 分支 → 二级节点</span></div>' +
        '<div class="tpl-col-body tpl-mindwrap" id="tplMindWrap">' + tplMindSvgMarkup() + '</div>' +
        '</section>' +
        '<section class="tpl-col tpl-col-text">' +
        '<div class="tpl-col-head"><span>文字 / 结构大纲</span><span class="tpl-col-note">分阶段要点</span></div>' +
        '<div class="tpl-col-body tpl-textbody">' +
        '<p class="tpl-intro">' + tplEscape(tpl.intro) + '</p>' + sectionsHtml +
        '</div>' +
        '</section>' +
        '<section class="tpl-col tpl-col-side">' +
        '<div class="tpl-col-head"><span>角色卡 · 设定卡</span><span class="tpl-col-note">' + tpl.characters.length + ' 个角色</span></div>' +
        '<div class="tpl-col-body tpl-sidebody">' +
        '<div class="tpl-side-label">角色</div>' + charHtml +
        '<div class="tpl-side-label">设定</div>' + settingHtml +
        '</div>' +
        '</section>' +
        '</div>' +
        '<div class="tpl-foot">' +
        '<span class="tpl-foot-note">套用会把模板结构追加到当前书的大纲根节点下，不覆盖已有内容。</span>' +
        '<div class="tpl-foot-actions">' +
        '<button type="button" class="tpl-btn" id="tplFootClose">关闭</button>' +
        '<button type="button" class="tpl-btn tpl-btn-primary" id="tplApplyBtn">套用到当前书</button>' +
        '</div>' +
        '</div>' +
        '</div>';

    document.body.insertAdjacentHTML('beforeend', html);

    var backdrop = document.getElementById('tplBackdrop');
    if (backdrop) backdrop.onclick = closeTemplatePanel;

    var closeBtn = document.getElementById('tplCloseBtn');
    if (closeBtn) closeBtn.onclick = closeTemplatePanel;

    var footClose = document.getElementById('tplFootClose');
    if (footClose) footClose.onclick = closeTemplatePanel;

    var applyBtn = document.getElementById('tplApplyBtn');
    if (applyBtn) {
        applyBtn.onclick = function () { applyTemplateToOutline(tpl); };
    }

    if (!document.__tplEscBound) {
        document.__tplEscBound = true;
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && document.getElementById('tplPanel')) closeTemplatePanel();
        });
    }

    renderTplMindMap(tpl);

    if (!tplMindResizeBound) {
        tplMindResizeBound = true;
        window.addEventListener('resize', function () {
            if (!document.getElementById('tplPanel')) return;
            var cur = tplGetById(tplPanelTemplateId);
            if (cur) renderTplMindMap(cur);
        });
    }
}

function closeTemplatePanel() {
    var panel = document.getElementById('tplPanel');
    if (panel) panel.remove();
    var backdrop = document.getElementById('tplBackdrop');
    if (backdrop) backdrop.remove();
    tplPanelTemplateId = null;
}

// ========== 思维导图：纯 SVG 放射状树（不依赖任何图表库） ==========

function tplNodeBox(text, fontSize) {
    var s = String(text || '');
    var width = Math.max(56, s.length * fontSize * 0.98 + 18);
    return { w: Math.round(width), h: fontSize <= 12 ? 24 : 32 };
}

function renderTplMindMap(tpl) {
    var wrap = document.getElementById('tplMindWrap');
    var svg = document.getElementById('tplMindSvg');
    if (!wrap || !svg || !tpl || !tpl.mind) return;

    var w = Math.max(wrap.clientWidth - 2, 360);
    var h = Math.max(wrap.clientHeight - 2, 300);

    svg.setAttribute('width', w);
    svg.setAttribute('height', h);
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);

    var branches = tpl.mind.branches || [];
    var cx = w / 2;
    var cy = h / 2;
    var kidR = Math.max(96, Math.min(w * 0.40, h * 0.38));
    var baseR = kidR * 0.58;

    var parts = [];
    var edges = [];
    var nodes = [];

    var centerText = tpl.mind.center || tpl.name;
    var centerBox = tplNodeBox(centerText, 14);
    nodes.push({
        x: cx, y: cy,
        w: centerBox.w + 8, h: centerBox.h + 8,
        text: centerText, size: 14, isCenter: true
    });

    var N = branches.length || 1;

    for (var i = 0; i < N; i++) {
        var b = branches[i];
        var angle = -Math.PI / 2 + (Math.PI * 2 * i) / N;
        var bx = cx + Math.cos(angle) * baseR;
        var by = cy + Math.sin(angle) * baseR;

        var bText = b.label || '';
        var bBox = tplNodeBox(bText, 12.5);
        nodes.push({ x: bx, y: by, w: bBox.w, h: bBox.h, text: bText, size: 12.5, isBranch: true });

        edges.push({ x1: cx, y1: cy, x2: bx, y2: by, strong: true });

        var kids = b.children || [];
        var spread = (Math.PI * 2 / N) * 0.42;
        for (var k = 0; k < kids.length; k++) {
            var t = kids.length === 1 ? 0 : (k / (kids.length - 1)) * 2 - 1;
            var ka = angle + t * spread;
            var kx = cx + Math.cos(ka) * kidR;
            var ky = cy + Math.sin(ka) * kidR;
            var kText = String(kids[k] || '');
            if (kText.length > 7) kText = kText.slice(0, 7) + '…';
            var kBox = tplNodeBox(kText, 11.5);
            nodes.push({ x: kx, y: ky, w: kBox.w, h: kBox.h, text: kText, size: 11.5, isLeaf: true });
            edges.push({ x1: bx, y1: by, x2: kx, y2: ky, strong: false });
        }
    }

    var pathHtml = edges.map(function (e) {
        // 二次贝塞尔：让连线从中点往外拱一点，视觉上像放射状树
        var mx = (e.x1 + e.x2) / 2;
        var my = (e.y1 + e.y2) / 2;
        var nx = -(e.y2 - e.y1) * 0.06;
        var ny = (e.x2 - e.x1) * 0.06;
        var d = 'M' + e.x1.toFixed(1) + ' ' + e.y1.toFixed(1) +
            ' Q' + (mx + nx).toFixed(1) + ' ' + (my + ny).toFixed(1) +
            ' ' + e.x2.toFixed(1) + ' ' + e.y2.toFixed(1);
        return '<path class="tpl-mind-line' + (e.strong ? ' is-strong' : '') + '" d="' + d + '" />';
    }).join('');

    var nodeHtml = nodes.map(function (n) {
        var cls = 'tpl-mind-node' + (n.isCenter ? ' is-center' : '') + (n.isBranch ? ' is-branch' : '') + (n.isLeaf ? ' is-leaf' : '');
        var x = n.x - n.w / 2;
        var y = n.y - n.h / 2;
        var textY = n.y + n.size * 0.36;
        return '<g class="' + cls + '">' +
            '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + n.w + '" height="' + n.h + '" rx="0" ry="0" />' +
            '<text x="' + n.x.toFixed(1) + '" y="' + textY.toFixed(1) + '" text-anchor="middle" ' +
            'style="font-size:' + n.size + 'px">' + tplEscape(n.text) + '</text>' +
            '</g>';
    }).join('');

    svg.innerHTML = pathHtml + nodeHtml;
}

// ========== 套用到当前书：追加到大纲根节点 ==========

function tplOutlineNodeId(prefix) {
    var base = prefix + '_' + Date.now().toString(36);
    var id = base;
    var n = 1;
    var exists = true;
    while (exists) {
        exists = false;
        for (var i = 0; i < outlineData.nodes.length; i++) {
            if (outlineData.nodes[i].id === id) { exists = true; break; }
        }
        if (exists) { id = base + '_' + (n++); }
    }
    return id;
}

function applyTemplateToOutline(tpl) {
    if (!tpl) return;

    if (typeof currentBookId === 'undefined' || !currentBookId) {
        if (typeof wpsToast === 'function') wpsToast('请先打开一本书，再套用模板', 'warn');
        return;
    }

    if (typeof getOutlineData === 'function') {
        try { getOutlineData(); } catch (e) {}
    }
    if (typeof outlineData === 'undefined' || !outlineData || !outlineData.nodes) {
        if (typeof wpsToast === 'function') wpsToast('大纲数据不可用，请先打开书籍的大纲', 'error');
        return;
    }

    var book = (typeof getBookById === 'function') ? getBookById(currentBookId) : null;
    var bookName = book && book.title ? book.title : '当前书';

    if (typeof confirm === 'function' &&
        !confirm('将把「' + tpl.name + '」的结构追加到《' + bookName + '》的大纲根节点下，不会覆盖已有内容。继续？')) {
        return;
    }

    var roots = outlineData.nodes.filter(function (n) { return n.parentId === null; });
    var nextOrder = roots.length;

    var rootId = tplOutlineNodeId('tpl_root');
    var rootNode = {
        id: rootId,
        parentId: null,
        type: 'folder',
        name: '模板 · ' + tpl.name,
        order: nextOrder,
        content: tpl.intro || ''
    };
    outlineData.nodes.push(rootNode);

    var sectionOrder = 0;
    (tpl.sections || []).forEach(function (sec) {
        var secId = tplOutlineNodeId('tpl_sec');
        outlineData.nodes.push({
            id: secId,
            parentId: rootId,
            type: 'folder',
            name: sec.title,
            order: sectionOrder++,
            content: (sec.items || []).join('\n')
        });

        var itemOrder = 0;
        (sec.items || []).forEach(function (item) {
            var text = String(item || '');
            var shortName = text.length > 24 ? text.slice(0, 24) + '…' : text;
            outlineData.nodes.push({
                id: tplOutlineNodeId('tpl_item'),
                parentId: secId,
                type: 'chapter',
                name: shortName,
                order: itemOrder++,
                content: text
            });
        });
    });

    // 角色卡与设定卡各成一个文件夹，内容落到节点正文里
    var extraOrder = sectionOrder;
    if (tpl.characters && tpl.characters.length) {
        var charId = tplOutlineNodeId('tpl_sec');
        outlineData.nodes.push({
            id: charId,
            parentId: rootId,
            type: 'folder',
            name: '角色卡（' + tpl.characters.length + '）',
            order: extraOrder++,
            content: tpl.characters.map(function (c) {
                return c.name + '｜身份：' + c.role + '｜动机：' + c.want + '｜弧光：' + c.arc;
            }).join('\n')
        });
        var charItemOrder = 0;
        tpl.characters.forEach(function (c) {
            outlineData.nodes.push({
                id: tplOutlineNodeId('tpl_item'),
                parentId: charId,
                type: 'chapter',
                name: String(c.name || '未命名角色'),
                order: charItemOrder++,
                content: '身份：' + c.role + '\n动机：' + c.want + '\n弧光：' + c.arc
            });
        });
    }

    if (tpl.settings && tpl.settings.length) {
        var setId = tplOutlineNodeId('tpl_sec');
        outlineData.nodes.push({
            id: setId,
            parentId: rootId,
            type: 'folder',
            name: '设定卡（' + tpl.settings.length + '）',
            order: extraOrder++,
            content: tpl.settings.join('\n')
        });
        var setItemOrder = 0;
        tpl.settings.forEach(function (s) {
            var text = String(s || '');
            outlineData.nodes.push({
                id: tplOutlineNodeId('tpl_item'),
                parentId: setId,
                type: 'chapter',
                name: text.length > 24 ? text.slice(0, 24) + '…' : text,
                order: setItemOrder++,
                content: text
            });
        });
    }

    outlineData.selectedId = rootId;

    try {
        if (typeof saveOutlineData === 'function') saveOutlineData();
    } catch (e) {
        console.error('保存大纲失败:', e);
    }

    try { localStorage.setItem('outline_expanded_' + rootId, 'true'); } catch (e) {}

    // 已经打开的大纲面板 / 侧栏同步刷新
    try {
        if (typeof renderOutlineTree === 'function') renderOutlineTree();
        if (typeof updateOutlineEditor === 'function') updateOutlineEditor();
        if (typeof renderCompactOutlineTree === 'function') renderCompactOutlineTree();
        if (typeof updateCompactEditor === 'function') updateCompactEditor();
    } catch (e) {
        console.warn('刷新大纲视图失败:', e);
    }

    if (typeof wpsToast === 'function') {
        wpsToast('已套用到当前书的大纲');
    }
}
