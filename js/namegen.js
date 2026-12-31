// ========== 起名生成器工具 ==========

var nameGenData = {
    type: 'person',          // 命名对象：person / monster / artifact / place / skill / sect
    favoriteChars: [],
    favoriteTypes: {},       // 收藏名 -> 类型，兼容旧的纯字符串收藏
    surnameMode: 'none',
    customSurname: '',
    genderPref: 'all',
    themePrefs: { 道具: false, 装备: false, 怪物: false },
    wordLength: '2',
    artifactSuffix: 'on',    // 法器：是否带器型后缀
    skillLength: '3',        // 招式：字数
    sectSuffix: 'on',        // 门派：是否带门派后缀
    requirement: ''
};

// 命名对象类型（三处渲染共用同一份）
var nameGenTypes = [
    { id: 'person', label: '人物', icon: '👤' },
    { id: 'monster', label: '怪物', icon: '🐉' },
    { id: 'artifact', label: '法器', icon: '🗡' },
    { id: 'place', label: '地名', icon: '🏔' },
    { id: 'skill', label: '招式', icon: '💥' },
    { id: 'sect', label: '门派', icon: '🏯' }
];

// 各类型参考示例（显示在选项区下方）
var nameGenExamples = {
    monster: '赤焰骨蛟 / 食梦貘 / 九幽噬魂蛛',
    artifact: '斩月 / 玄水葫芦 / 九转还魂幡',
    place: '落霞谷 / 北冥雪原 / 云梦泽',
    skill: '流云三叠斩 / 焚天诀 / 踏雪无痕',
    sect: '青云阁 / 月影楼 / 百花谷'
};

// ========== 数据操作 ==========

// 补齐新增字段，保证旧版本 localStorage 数据可用
function ensureNameGenDefaults() {
    if (!nameGenData.favoriteChars || typeof nameGenData.favoriteChars.length !== 'number') {
        nameGenData.favoriteChars = [];
    }
    if (!nameGenData.favoriteTypes || typeof nameGenData.favoriteTypes !== 'object') nameGenData.favoriteTypes = {};
    if (!nameGenData.themePrefs || typeof nameGenData.themePrefs !== 'object') {
        nameGenData.themePrefs = { 道具: false, 装备: false, 怪物: false };
    }
    if (nameGenData.type === undefined) nameGenData.type = 'person';
    if (nameGenData.surnameMode === undefined) nameGenData.surnameMode = 'none';
    if (nameGenData.customSurname === undefined) nameGenData.customSurname = '';
    if (nameGenData.genderPref === undefined) nameGenData.genderPref = 'all';
    if (nameGenData.wordLength === undefined) nameGenData.wordLength = '2';
    if (nameGenData.requirement === undefined) nameGenData.requirement = '';
    if (!nameGenData.artifactSuffix) nameGenData.artifactSuffix = 'on';
    if (!nameGenData.skillLength) nameGenData.skillLength = '3';
    if (!nameGenData.sectSuffix) nameGenData.sectSuffix = 'on';
    // 类型值非法时回到人物
    var ok = false;
    for (var i = 0; i < nameGenTypes.length; i++) {
        if (nameGenTypes[i].id === nameGenData.type) ok = true;
    }
    if (!ok) nameGenData.type = 'person';
}

function loadNameGenSettings() {
    var bookId = currentBookId || 'global';
    var key = 'openwrite_namegen_' + bookId;
    var saved = localStorage.getItem(key);
    if (saved) {
        try {
            var data = JSON.parse(saved);
            nameGenData = data;
            ensureNameGenDefaults();
            return;
        } catch(e) {}
    }
    // 默认设置
    nameGenData.type = 'person';
    nameGenData.favoriteChars = [];
    nameGenData.favoriteTypes = {};
    nameGenData.surnameMode = 'none';
    nameGenData.customSurname = '';
    nameGenData.genderPref = 'all';
    nameGenData.themePrefs = { 道具: false, 装备: false, 怪物: false };
    nameGenData.wordLength = '2';
    nameGenData.artifactSuffix = 'on';
    nameGenData.skillLength = '3';
    nameGenData.sectSuffix = 'on';
    nameGenData.requirement = '';
    ensureNameGenDefaults();
}

function saveNameGenSettings() {
    var bookId = currentBookId || 'global';
    var key = 'openwrite_namegen_' + bookId;
    localStorage.setItem(key, JSON.stringify(nameGenData));
}

// ========== 词库 ==========

var nameGenChars = {
    person: ["吕斯","龚湛","周峻峰","庄非凡","宫瑜","乔森","杜敬","史宗裕","刘津卫","游京","朱柯礼","涂湛","邹尚","白凛","殷乔","马奔","冯竣","虞归舟","成然","汪昀","纪云霆","叶尘","雪灵儿","墨渊"],
    force: ["青云阁","月影楼","玄天宗","凌霄殿","听雨轩","破军府","百花谷","流云渡","落星宗","冰雪宫","魔渊","天机阁"],
    place: ["沧澜江","断龙崖","落星原","凤凰台","无涯海","青丘山","归墟境","白露洲","苍梧山","云梦泽"],
    special: ["破空斩","霜月刃","星陨","麒麟臂","幻影步","青冥剑","啸月狼","烛龙","赤焰甲","玄冰蛊","紫霄幻月指","霜华玲珑塔"],
    gender: ["然","兮","云","霄","逸","澄","安","临","清","霁","和","宁","初","随","玄","微"],
    male: ["锋","刚","毅","辰","豪","渊","烈","铮","武","雄","威","勇"],
    female: ["柔","婉","雅","汐","梦","萱","婵","瑶","琳","雪","晴","月"]
};

var commonSurnames = ["李","王","张","刘","陈","赵","周","吴","郑","孙","林","郭","马","朱","胡","徐","高","黄","萧","沈"];
var doubleSurnames = ["欧阳","慕容","上官","诸葛","司徒","令狐","独孤","轩辕","尉迟","长孙","宇文","呼延"];

// ========== 各类型专用词库 ==========

// 怪物：前缀（颜色/凶戾/数量）+ 动作意象 + 主体（兽/虫/灵）+ 后缀
var nameGenMonsterBanks = {
    prefix: ["赤焰","玄冰","墨鳞","血瞳","幽蓝","苍骨","紫电","青煞","黑水","九幽","千年","万载","百目","双头","三尾","赤目","玄甲","白骨","黄泉","幽冥","修罗","夜行","蚀骨","熔岩","寒霜","碧火","铜皮","铁齿","朱焰","金鳞"],
    action: ["噬魂","食梦","吞月","裂云","穿心","断骨","碎星","泣血","惊涛","腐肉","摄魄","逐风","破军","镇岳","锁魂","踏尘","焚心","吞山"],
    core: ["骨","鳞","蛟","蟒","蛛","狼","虎","豹","蛇","蝠","蝎","蟾","螭","枭","鸦","蜈","虺","鲲","猿","狮","犀","龟","蝶","魈"],
    tail: ["蛟","魈","魅","煞","兽","妖","魔","蛊","魍","魉","尸","灵","鬼","蛛","貘","蟒","枭","蛇"]
};

// 法器：修饰前缀 + 动作 + 核心 + 意象词 + 器型后缀
var nameGenArtifactBanks = {
    prefix: ["玄水","九转","太虚","赤霄","青冥","寒山","流萤","镇岳","落星","焚天","碧落","无相","紫微","素心","霜华","沧浪","琉璃","玄武","朱雀","麒麟","残雪","孤鸿","扶桑","昆吾","太阿","醉月","听雨","断岳"],
    verb: ["斩","断","焚","碎","裂","镇","御","唤","囚","封","照","映","惊","夺","饮","破","逐","噬"],
    core: ["月","云","水","风","霜","雪","星","日","雷","山","川","魂","魄","血","龙","虎","凤","龟","蛇","花","叶","影","光","尘"],
    coreWord: ["还魂","照影","映月","吞星","伏魔","镇岳","流光","听雨","藏锋","问天","不周","须弥","昆仑","九霄","斩月","焚天","碎星","断水","惊鸿","裂云"],
    tail: ["剑","刀","幡","珠","镜","铃","葫芦","塔","印","梭","鞭","扇","伞","笛","琴","钟","鼎","盘","环","钩","枪","戟","弓","尺","卷","碑"]
};

// 地名：修饰词 + 单字修饰 + 地貌
var nameGenPlaceBanks = {
    prefix: ["落霞","北冥","云梦","苍梧","碧落","青丘","无涯","断龙","归墟","白露","玄冰","赤霄","浮玉","流沙","寒山","醉月","栖霞","听雪","不归","天枢","九曲","千机","万仞","孤山","望舒","忘川","幽都","空桑","蓬莱","扶摇","凌霄","烟波","碧水","丹霞","灵溪"],
    mod: ["雪","风","云","月","霜","雾","雷","火","龙","虎","青","碧","幽","苍","寒","赤","黑","白","紫","金"],
    terrain: ["山","谷","峰","泽","林","关","城","渊","岛","岭","崖","涧","渡","原","洲","海","江","湖","川","峡","洞","墟","陵","台","门","堡","窟","坪","坡","泉"],
    terrain2: ["雪原","荒漠","大泽","深谷","绝壁","古城","雄关","荒野","秘境","长河","孤岛","洞天","幽林","云海","断崖","寒潭","残垣","花海","沼泽","石林"]
};

// 招式：意象词 + 动作词 + 核心字 + 招式尾字
var nameGenSkillBanks = {
    image: ["流云","焚天","踏雪","断岳","惊鸿","破军","裂空","逐月","寒江","星河","落英","噬魂","回风","听雨","斩浪","撕风","裂石","吞云","傲雪","碎星"],
    verb: ["三叠","无痕","连环","九转","千幻","一闪","七绝","百炼","如风","似水","惊天","回风","逐影","穿云","叠浪","无双","追命","破虚"],
    core: ["空","石","水","风","云","月","影","岳","涛","霜","星","雷","光","尘"],
    verbOne: ["破","裂","断","惊","御","踏","焚","碎","夺","封","逐","斩"],
    tail1: ["掌","拳","指","爪","步","诀","劲","剑","刀","气","式","影"],
    tail2: ["刀法","剑法","身法","步法","掌法","心法","诀要","秘技","真解"]
};

// 门派/组织：名号 + 门派后缀
var nameGenSectBanks = {
    prefix: ["青云","月影","玄天","凌霄","听雨","破军","百花","流云","落星","冰雪","天机","血河","幽泉","白骨","青莲","紫阳","无相","太玄","昆仑","蓬莱","寒山","赤霞","金乌","夜阑","问道","长生","浮屠","九幽","残阳","沧澜"],
    suffix: ["阁","楼","宗","殿","派","门","宫","教","帮","会","堂","府","寺","谷","山庄","书院","盟"]
};

// ========== 类型选择器（三处渲染共用） ==========

function getNameGenType() {
    var t = nameGenData.type;
    for (var i = 0; i < nameGenTypes.length; i++) {
        if (nameGenTypes[i].id === t) return t;
    }
    return 'person';
}

function isPersonType() {
    return getNameGenType() === 'person';
}

function nameGenTypeLabel(typeId) {
    for (var i = 0; i < nameGenTypes.length; i++) {
        if (nameGenTypes[i].id === typeId) return nameGenTypes[i].label;
    }
    return '名字';
}

// 类型按钮组（内联样式，侧栏 / 标签页 / 独立面板 / 紧凑面板通用）
function renderNameGenTypeGroup(compact) {
    var cur = getNameGenType();
    var padding = compact ? '2px 8px;font-size:11px;' : '4px 12px;font-size:12px;';
    return nameGenTypes.map(function(t) {
        var active = (t.id === cur) ? 'background:#9b784e;color:white;' : 'background:#f0f0f0;';
        return '<button data-ngType="' + t.id + '" style="padding:' + padding + 'border:none;border-radius:20px;cursor:pointer;' + active + '">' + t.icon + ' ' + t.label + '</button>';
    }).join('');
}

// 通用小胶囊按钮
function nameGenOptionBtn(field, value, label, active, padding) {
    var style = 'padding:' + padding + 'border:none;border-radius:20px;cursor:pointer;' + (active ? 'background:#9b784e;color:white;' : 'background:#f0f0f0;');
    return '<button data-ngOpt="' + field + '" data-ngVal="' + value + '" style="' + style + '">' + label + '</button>';
}

// 非人物类型的专属选项
function renderNameGenTypeOptions(compact) {
    var type = getNameGenType();
    var padding = compact ? '2px 10px;font-size:11px;' : '4px 12px;font-size:12px;';
    var labelStyle = 'font-size:' + (compact ? '11px' : '12px') + '; color:#888; margin-bottom:4px;';
    var gap = compact ? '8px' : '12px';
    var html = '';

    if (type === 'artifact') {
        html += '<div style="margin-bottom:' + gap + ';">';
        html += '<div style="' + labelStyle + '">🗡 器型后缀</div>';
        html += '<div style="display:flex; gap:6px; flex-wrap:wrap;">';
        html += nameGenOptionBtn('artifactSuffix', 'on', '带器型', nameGenData.artifactSuffix !== 'off', padding);
        html += nameGenOptionBtn('artifactSuffix', 'off', '不带', nameGenData.artifactSuffix === 'off', padding);
        html += '</div></div>';
    } else if (type === 'skill') {
        html += '<div style="margin-bottom:' + gap + ';">';
        html += '<div style="' + labelStyle + '">📖 招式字数</div>';
        html += '<div style="display:flex; gap:6px; flex-wrap:wrap;">';
        ['2', '3', '4', '5'].map(function(len) {
            html += nameGenOptionBtn('skillLength', len, len + '字', nameGenData.skillLength === len, padding);
        });
        html += '</div></div>';
    } else if (type === 'sect') {
        html += '<div style="margin-bottom:' + gap + ';">';
        html += '<div style="' + labelStyle + '">🏯 门派后缀</div>';
        html += '<div style="display:flex; gap:6px; flex-wrap:wrap;">';
        html += nameGenOptionBtn('sectSuffix', 'on', '带后缀', nameGenData.sectSuffix !== 'off', padding);
        html += nameGenOptionBtn('sectSuffix', 'off', '不带', nameGenData.sectSuffix === 'off', padding);
        html += '</div></div>';
    }

    if (nameGenExamples[type]) {
        html += '<div style="font-size:11px;color:#bbb;line-height:1.6;margin-bottom:' + gap + ';">示例：' + nameGenExamples[type] + '</div>';
    }
    return html;
}

function bindNameGenTypeOptionEvents(scope) {
    if (!scope || !scope.querySelectorAll) return;
    var btns = scope.querySelectorAll('[data-ngOpt]');
    for (var i = 0; i < btns.length; i++) {
        btns[i].onclick = function() {
            nameGenData[this.getAttribute('data-ngOpt')] = this.getAttribute('data-ngVal');
            saveNameGenSettings();
            refreshNameGenTypeUI();
        };
    }
}

// 切换类型后刷新人物专属选项与非人物选项的显示
function refreshNameGenTypeUI() {
    var person = isPersonType();
    var personBoxes = document.querySelectorAll('.namegen-person-options');
    for (var i = 0; i < personBoxes.length; i++) {
        personBoxes[i].style.display = person ? '' : 'none';
    }
    var extraBoxes = document.querySelectorAll('.namegen-extra-options');
    for (var j = 0; j < extraBoxes.length; j++) {
        var compact = extraBoxes[j].getAttribute('data-compact') === '1';
        extraBoxes[j].innerHTML = person ? '' : renderNameGenTypeOptions(compact);
        if (!person) bindNameGenTypeOptionEvents(extraBoxes[j]);
    }
}

function setNameGenType(type) {
    if (!type) return;
    nameGenData.type = type;
    saveNameGenSettings();
    var btns = document.querySelectorAll('[data-ngType]');
    for (var i = 0; i < btns.length; i++) {
        var on = btns[i].getAttribute('data-ngType') === type;
        btns[i].style.background = on ? '#9b784e' : '#f0f0f0';
        btns[i].style.color = on ? 'white' : '';
    }
    refreshNameGenTypeUI();
}

// ========== 渲染起名器 ==========

function renderNameGen() {
    var container = document.getElementById('nameGenContainer');
    if (!container) return;
    
    loadNameGenSettings();
    
    container.innerHTML = `
        <div class="namegen-container" style="display:flex; height:100%; width:100%;">
            <!-- 左侧：词库选择 -->
            <div class="namegen-sidebar" style="width:320px; min-width:240px; max-width:400px; background:var(--panel-bg, rgba(255,255,255,0.95)); backdrop-filter:blur(8px); border-right:1px solid var(--border-color, rgba(0,0,0,0.08)); display:flex; flex-direction:column; flex-shrink:0; overflow-y:auto; padding:16px;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
                    <span style="font-weight:600;">✏️ 起名生成器</span>
                    <button id="nameGenCloseBtn" style="background:none; border:none; cursor:pointer; font-size:16px;">✕</button>
                </div>
                
                <div style="margin-bottom:12px;">
                    <div style="font-size:12px; color:#888; margin-bottom:4px;">🏷 类型</div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;" id="nameGenTypeGroup">
                        ${renderNameGenTypeGroup(false)}
                    </div>
                </div>
                
                <div class="namegen-person-options" data-compact="0">
                <div style="margin-bottom:12px;">
                    <div style="font-size:12px; color:#888; margin-bottom:4px;">📖 字数（不含姓氏）</div>
                    <div style="display:flex; gap:6px;" id="nameGenLengthGroup">
                        ${['1','2','3','不限'].map(function(len) {
                            var active = (len === nameGenData.wordLength) ? 'background:#9b784e; color:white;' : 'background:#f0f0f0;';
                            return '<button data-len="' + len + '" style="padding:4px 14px; border:none; border-radius:20px; cursor:pointer; font-size:13px; ' + active + '">' + len + '</button>';
                        }).join('')}
                    </div>
                </div>
                
                <div style="margin-bottom:12px;">
                    <div style="font-size:12px; color:#888; margin-bottom:4px;">👤 姓氏</div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        ${['none','single','double'].map(function(mode) {
                            var active = (mode === nameGenData.surnameMode) ? 'background:#9b784e; color:white;' : 'background:#f0f0f0;';
                            var label = mode === 'none' ? '无姓' : (mode === 'single' ? '单姓' : '复姓');
                            return '<button data-mode="' + mode + '" style="padding:4px 12px; border:none; border-radius:20px; cursor:pointer; font-size:12px; ' + active + '">' + label + '</button>';
                        }).join('')}
                    </div>
                    <input type="text" id="nameGenCustomSurname" placeholder="自定义姓氏" value="${nameGenData.customSurname || ''}" style="width:100%; margin-top:6px; padding:4px 8px; border:1px solid var(--border-color, #ddd); border-radius:6px; font-size:12px; background:transparent; color:var(--text-color, #333);">
                </div>
                
                <div style="margin-bottom:12px;">
                    <div style="font-size:12px; color:#888; margin-bottom:4px;">⚧ 性别倾向</div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        ${['all','男','女','中性'].map(function(g) {
                            var active = (g === nameGenData.genderPref) ? 'background:#9b784e; color:white;' : 'background:#f0f0f0;';
                            return '<button data-gender="' + g + '" style="padding:4px 12px; border:none; border-radius:20px; cursor:pointer; font-size:12px; ' + active + '">' + g + '</button>';
                        }).join('')}
                    </div>
                </div>
                
                <div style="margin-bottom:12px;">
                    <div style="font-size:12px; color:#888; margin-bottom:4px;">🎭 主题偏好</div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        ${['道具','装备','怪物'].map(function(t) {
                            var checked = nameGenData.themePrefs[t] ? 'checked' : '';
                            return '<label style="font-size:12px; display:flex; align-items:center; gap:4px; background:#f0f0f0; padding:2px 10px; border-radius:20px; cursor:pointer;"><input type="checkbox" data-theme="' + t + '" ' + checked + '> ' + t + '</label>';
                        }).join('')}
                    </div>
                </div>
                
                </div><!-- /人物专属选项 -->
                
                <div class="namegen-extra-options" data-compact="0"></div>
                
                <div style="margin-bottom:12px;">
                    <div style="font-size:12px; color:#888; margin-bottom:4px;">📝 特殊要求</div>
                    <input type="text" id="nameGenRequirement" placeholder="如：带'剑'字、古风风格..." value="${nameGenData.requirement || ''}" style="width:100%; padding:6px 10px; border:1px solid var(--border-color, #ddd); border-radius:6px; font-size:12px; background:transparent; color:var(--text-color, #333);">
                </div>
                
                <div style="margin-top:auto; display:flex; gap:8px;">
                    <button id="nameGenGenerateBtn" style="flex:1; padding:10px; background:#9b784e; color:white; border:none; border-radius:8px; cursor:pointer; font-size:14px; font-weight:600;">🎲 随机生成</button>
                    <button id="nameGenFavoriteBtn" style="padding:10px 12px; background:#f0f0f0; border:none; border-radius:8px; cursor:pointer; font-size:16px;">⭐</button>
                </div>
            </div>
            
            <!-- 右侧：结果显示 + 收藏 -->
            <div class="namegen-result" style="flex:1; display:flex; flex-direction:column; background:var(--panel-bg, rgba(255,255,255,0.9)); overflow:hidden; padding:20px;">
                <div style="text-align:center; padding:20px 0; border-bottom:1px solid var(--border-color, rgba(0,0,0,0.08));">
                    <div style="font-size:48px; font-weight:800; letter-spacing:4px; color:var(--text-color, #333);" id="nameGenResult">妙笔生花</div>
                    <div style="font-size:12px; color:#888; margin-top:8px;">✨ 点击"随机生成"获取灵感</div>
                </div>
                
                <div style="flex:1; overflow-y:auto; padding:16px 0;">
                    <div style="font-size:13px; color:#888; margin-bottom:12px;">⭐ 收藏列表</div>
                    <div id="nameGenFavoriteList" style="display:flex; flex-wrap:wrap; gap:8px;"></div>
                    <div style="font-size:11px; color:#ccc; margin-top:12px;">💡 点击收藏的名字可复制到剪贴板</div>
                </div>
                
                <div style="padding-top:12px; border-top:1px solid var(--border-color, rgba(0,0,0,0.08)); display:flex; gap:8px;">
                    <button id="nameGenClearFavoritesBtn" style="padding:6px 12px; background:#dc3545; color:white; border:none; border-radius:6px; cursor:pointer; font-size:12px;">清空收藏</button>
                    <button id="nameGenCopyResultBtn" style="padding:6px 12px; background:#6c757d; color:white; border:none; border-radius:6px; cursor:pointer; font-size:12px;">📋 复制结果</button>
                </div>
            </div>
        </div>
    `;
    
    bindNameGenEvents();
    renderNameGenFavorites();
    loadNameGenSettings();
    refreshNameGenTypeUI();
}

// ========== 绑定事件 ==========

function bindNameGenEvents() {
    // 关闭
    document.getElementById('nameGenCloseBtn').onclick = closeNameGenPanel;
    
    // 类型选择
    document.querySelectorAll('[data-ngType]').forEach(function(btn) {
        btn.onclick = function() {
            setNameGenType(this.getAttribute('data-ngType'));
        };
    });
    
    // 长度选择
    document.querySelectorAll('#nameGenLengthGroup button').forEach(function(btn) {
        btn.onclick = function() {
            document.querySelectorAll('#nameGenLengthGroup button').forEach(function(b) {
                b.style.background = '#f0f0f0';
                b.style.color = '';
            });
            this.style.background = '#9b784e';
            this.style.color = 'white';
            nameGenData.wordLength = this.getAttribute('data-len');
            saveNameGenSettings();
        };
    });
    
    // 姓氏模式
    document.querySelectorAll('[data-mode]').forEach(function(btn) {
        btn.onclick = function() {
            document.querySelectorAll('[data-mode]').forEach(function(b) {
                b.style.background = '#f0f0f0';
                b.style.color = '';
            });
            this.style.background = '#9b784e';
            this.style.color = 'white';
            nameGenData.surnameMode = this.getAttribute('data-mode');
            saveNameGenSettings();
        };
    });
    
    // 自定义姓氏
    document.getElementById('nameGenCustomSurname').oninput = function() {
        nameGenData.customSurname = this.value;
        saveNameGenSettings();
    };
    
    // 性别倾向
    document.querySelectorAll('[data-gender]').forEach(function(btn) {
        btn.onclick = function() {
            document.querySelectorAll('[data-gender]').forEach(function(b) {
                b.style.background = '#f0f0f0';
                b.style.color = '';
            });
            this.style.background = '#9b784e';
            this.style.color = 'white';
            nameGenData.genderPref = this.getAttribute('data-gender');
            saveNameGenSettings();
        };
    });
    
    // 主题偏好
    document.querySelectorAll('[data-theme]').forEach(function(cb) {
        cb.onchange = function() {
            nameGenData.themePrefs[this.getAttribute('data-theme')] = this.checked;
            saveNameGenSettings();
        };
    });
    
    // 特殊要求
    document.getElementById('nameGenRequirement').oninput = function() {
        nameGenData.requirement = this.value;
        saveNameGenSettings();
    };
    
    // 生成
    document.getElementById('nameGenGenerateBtn').onclick = function() {
        var name = generateName();
        document.getElementById('nameGenResult').textContent = name;
        // 添加动画效果
        var el = document.getElementById('nameGenResult');
        el.style.transition = 'transform 0.2s';
        el.style.transform = 'scale(1.1)';
        setTimeout(function() { el.style.transform = 'scale(1)'; }, 200);
    };
    
    // 收藏
    document.getElementById('nameGenFavoriteBtn').onclick = function() {
        var name = document.getElementById('nameGenResult').textContent;
        if (name && name !== '妙笔生花' && nameGenData.favoriteChars.indexOf(name) === -1) {
            nameGenData.favoriteChars.push(name);
            nameGenData.favoriteTypes[name] = getNameGenType();
            saveNameGenSettings();
            renderNameGenFavorites();
        } else if (nameGenData.favoriteChars.indexOf(name) !== -1) {
            alert('已收藏过这个名字');
        } else {
            alert('请先生成一个名字');
        }
    };
    
    // 清空收藏
    document.getElementById('nameGenClearFavoritesBtn').onclick = function() {
        if (confirm('确定清空所有收藏吗？')) {
            nameGenData.favoriteChars = [];
            nameGenData.favoriteTypes = {};
            saveNameGenSettings();
            renderNameGenFavorites();
        }
    };
    
    // 复制结果
    document.getElementById('nameGenCopyResultBtn').onclick = function() {
        var name = document.getElementById('nameGenResult').textContent;
        if (name && name !== '妙笔生花') {
            navigator.clipboard.writeText(name).then(function() {
                alert('已复制：' + name);
            }).catch(function() {
                // 降级方案
                var textarea = document.createElement('textarea');
                textarea.value = name;
                document.body.appendChild(textarea);
                textarea.select();
                document.execCommand('copy');
                document.body.removeChild(textarea);
                alert('已复制：' + name);
            });
        } else {
            alert('请先生成一个名字');
        }
    };
    
    // 键盘快捷键：回车生成
    document.addEventListener('keydown', function(e) {
        if (e.key === 'Enter' && document.activeElement && 
            (document.activeElement.id === 'nameGenRequirement' || 
             document.activeElement.id === 'nameGenCustomSurname')) {
            document.getElementById('nameGenGenerateBtn').click();
        }
    });
}

// ========== 生成名字（各类型共用入口） ==========

function nameGenPick(arr) {
    if (!arr || arr.length === 0) return '';
    return arr[Math.floor(Math.random() * arr.length)];
}

// 从词库里挑一个不等于 exclude 的词，避免叠字
function nameGenPickExcept(arr, exclude) {
    var list = [];
    for (var i = 0; i < arr.length; i++) {
        if (arr[i] !== exclude) list.push(arr[i]);
    }
    return nameGenPick(list.length ? list : arr);
}

// 去掉相邻重复字，如「听雪雪原」→「听雪原」
function nameGenDedup(str) {
    var out = '';
    for (var i = 0; i < str.length; i++) {
        if (i > 0 && str.charAt(i) === str.charAt(i - 1)) continue;
        out += str.charAt(i);
    }
    return out;
}

// 按当前类型分发到各自的生成逻辑
function generateName() {
    var type = getNameGenType();
    var name = '';
    if (type === 'monster') {
        name = generateMonsterName();
    } else if (type === 'artifact') {
        name = generateArtifactName();
    } else if (type === 'place') {
        name = generatePlaceName();
    } else if (type === 'skill') {
        name = generateSkillName();
    } else if (type === 'sect') {
        name = generateSectName();
    } else {
        name = generatePersonName();
    }
    return applyNameGenRequirement(name);
}

// 特殊要求（简单处理）：如要求里写了「带'剑'字」，就尝试把该字替换进去
function applyNameGenRequirement(fullName) {
    if (!nameGenData.requirement) return fullName;
    var req = nameGenData.requirement;
    var chars = req.match(/['"“](.)['"”]/);
    if (chars && chars[1]) {
        var targetChar = chars[1];
        if (fullName.indexOf(targetChar) === -1 && fullName.length > 1) {
            var pos = Math.floor(Math.random() * fullName.length);
            var arr = fullName.split('');
            arr[pos] = targetChar;
            fullName = arr.join('');
        }
    }
    return fullName;
}

// 人物名（原有逻辑保持不变）
function generatePersonName() {
    var wordLength = nameGenData.wordLength === '不限' ? Math.floor(Math.random() * 3) + 1 : parseInt(nameGenData.wordLength);
    
    // 构建词库
    var pool = [];
    var allChars = nameGenChars.person.concat(
        nameGenChars.force, nameGenChars.place, 
        nameGenChars.special, nameGenChars.gender
    );
    
    // 根据性别过滤
    var genderPool = [];
    if (nameGenData.genderPref === '男') {
        genderPool = nameGenChars.male.concat(nameGenChars.gender);
    } else if (nameGenData.genderPref === '女') {
        genderPool = nameGenChars.female.concat(nameGenChars.gender);
    } else if (nameGenData.genderPref === '中性') {
        genderPool = nameGenChars.gender;
    } else {
        genderPool = nameGenChars.male.concat(nameGenChars.female, nameGenChars.gender);
    }
    
    // 主题词
    var themePool = [];
    if (nameGenData.themePrefs.道具) themePool = themePool.concat(['珠','玉','环','铃','伞','笛','扇','鼎','镜','印']);
    if (nameGenData.themePrefs.装备) themePool = themePool.concat(['剑','刀','甲','铠','弓','盾','枪','戈','戟','刃']);
    if (nameGenData.themePrefs.怪物) themePool = themePool.concat(['煞','魇','妖','魔','兽','鬼','狰','狞','魁','魉']);
    
    // 合并词库
    pool = pool.concat(genderPool, themePool);
    if (pool.length === 0) pool = allChars;
    
    // 去重
    pool = pool.filter(function(item, index) { return pool.indexOf(item) === index; });
    
    // 生成名字主体
    var nameBody = '';
    for (var i = 0; i < wordLength; i++) {
        var char = pool[Math.floor(Math.random() * pool.length)];
        if (char.length > 2) char = char.substring(0, 2);
        nameBody += char;
    }
    
    // 截取到目标长度
    if (nameBody.length > wordLength) nameBody = nameBody.slice(0, wordLength);
    
    // 添加姓氏
    var fullName = '';
    if (nameGenData.surnameMode === 'single') {
        var surname = nameGenData.customSurname || commonSurnames[Math.floor(Math.random() * commonSurnames.length)];
        fullName = surname + nameBody;
    } else if (nameGenData.surnameMode === 'double') {
        var surname = nameGenData.customSurname || doubleSurnames[Math.floor(Math.random() * doubleSurnames.length)];
        fullName = surname + nameBody;
    } else {
        fullName = nameBody;
    }
    
    return fullName;
}

// 怪物：前缀 + 主体/意象 + 后缀，2-5 字
function generateMonsterName() {
    var prefix = nameGenPick(nameGenMonsterBanks.prefix);
    var action = nameGenPick(nameGenMonsterBanks.action);
    var core = nameGenPick(nameGenMonsterBanks.core);
    var tail = nameGenPickExcept(nameGenMonsterBanks.tail, core);
    var roll = Math.random();
    var name = '';
    if (roll < 0.2) {
        name = action + tail;             // 食梦貘
    } else if (roll < 0.45) {
        name = prefix + tail;             // 赤焰蛟
    } else if (roll < 0.78) {
        name = prefix + core + tail;      // 赤焰骨蛟
    } else {
        name = prefix + action + tail;    // 九幽噬魂蛛
    }
    return nameGenDedup(name);
}

// 法器：动作/修饰 + 核心意象 + 器型后缀，2-5 字
function generateArtifactName() {
    var prefix = nameGenPick(nameGenArtifactBanks.prefix);
    var verb = nameGenPick(nameGenArtifactBanks.verb);
    var core = nameGenPick(nameGenArtifactBanks.core);
    var coreWord = nameGenPick(nameGenArtifactBanks.coreWord);
    var tail = nameGenPick(nameGenArtifactBanks.tail);
    var roll = Math.random();
    var name = '';
    if (nameGenData.artifactSuffix !== 'off') {
        if (roll < 0.4) {
            name = prefix + tail;                 // 玄水葫芦
        } else if (roll < 0.85) {
            name = prefix + coreWord + tail;      // 九转还魂幡
        } else {
            name = verb + coreWord + tail;        // 斩月梭
        }
    } else {
        if (roll < 0.42) {
            name = verb + core;                   // 斩月
        } else if (roll < 0.78) {
            name = prefix + core;                 // 玄水镜
        } else {
            name = verb + coreWord;               // 焚天
        }
    }
    return nameGenDedup(name);
}

// 地名：修饰词 + 单字修饰 + 地貌，3-5 字
function generatePlaceName() {
    var prefix = nameGenPick(nameGenPlaceBanks.prefix);
    var mod = nameGenPick(nameGenPlaceBanks.mod);
    var terrain = nameGenPick(nameGenPlaceBanks.terrain);
    var terrain2 = nameGenPick(nameGenPlaceBanks.terrain2);
    var roll = Math.random();
    var name = '';
    if (roll < 0.4) {
        name = prefix + terrain;            // 落霞谷
    } else if (roll < 0.75) {
        name = prefix + mod + terrain;      // 北冥雪原
    } else {
        name = prefix + terrain2;           // 断龙绝壁
    }
    return nameGenDedup(name);
}

// 招式：意象词 + 动作词 + 招式尾字，2-5 字
function generateSkillName() {
    var len = parseInt(nameGenData.skillLength);
    if (isNaN(len)) len = 3;
    var image = nameGenPick(nameGenSkillBanks.image);
    var verb = nameGenPick(nameGenSkillBanks.verb);
    var verbOne = nameGenPick(nameGenSkillBanks.verbOne);
    var core = nameGenPick(nameGenSkillBanks.core);
    var tail1 = nameGenPick(nameGenSkillBanks.tail1);
    var tail2 = nameGenPick(nameGenSkillBanks.tail2);
    var name = '';
    if (len <= 2) {
        name = verbOne + core;                                                    // 裂空
    } else if (len === 3) {
        name = image + tail1;                                                     // 焚天诀
    } else if (len === 4) {
        name = (Math.random() < 0.5) ? (image + verb) : (image + tail2);           // 踏雪无痕 / 焚天刀法
    } else {
        name = image + verb + tail1;                                              // 流云三叠斩
    }
    return nameGenDedup(name);
}

// 门派/组织：名号 + 门派后缀
function generateSectName() {
    var prefix = nameGenPick(nameGenSectBanks.prefix);
    if (nameGenData.sectSuffix === 'off') return prefix;
    return prefix + nameGenPick(nameGenSectBanks.suffix);
}

// ========== 收藏列表 ==========

function renderNameGenFavorites() {
    var container = document.getElementById('nameGenFavoriteList');
    if (!container) return;
    
    if (nameGenData.favoriteChars.length === 0) {
        container.innerHTML = '<div style="color:#ccc; font-size:12px;">暂无收藏</div>';
        return;
    }
    
    container.innerHTML = '';
    nameGenData.favoriteChars.forEach(function(name) {
        var span = document.createElement('span');
        span.style.cssText = 'padding:4px 12px; background:rgba(155,120,78,0.15); border-radius:20px; font-size:13px; cursor:pointer; transition:background 0.2s;';
        span.textContent = name;
        // 收藏时记录了类型就显示出来（旧收藏没有类型，直接忽略）
        var favType = nameGenData.favoriteTypes && nameGenData.favoriteTypes[name];
        if (favType) span.title = nameGenTypeLabel(favType);
        span.onclick = function() {
            navigator.clipboard.writeText(name).then(function() {
                alert('已复制：' + name);
            }).catch(function() {
                var textarea = document.createElement('textarea');
                textarea.value = name;
                document.body.appendChild(textarea);
                textarea.select();
                document.execCommand('copy');
                document.body.removeChild(textarea);
                alert('已复制：' + name);
            });
        };
        span.onmouseenter = function() { this.style.background = 'rgba(155,120,78,0.3)'; };
        span.onmouseleave = function() { this.style.background = 'rgba(155,120,78,0.15)'; };
        container.appendChild(span);
    });
}

// ========== 打开/关闭 ==========

function openNameGenPanel() {
    var existingPage = document.querySelector('.page[data-page="namegen_panel"]');
    if (existingPage) {
        switchToTab('namegen_panel');
        return;
    }
    
    var bookId = currentBookId || 'global';
    var tabId = 'namegen_panel';
    openTabs.push({ id: tabId, title: '✏️ 起名', type: 'namegen', bookId: bookId });
    renderTabs();
    
    var pagesContainer = document.getElementById('pagesContainer');
    var pageDiv = document.createElement('div');
    pageDiv.className = 'page';
    pageDiv.setAttribute('data-page', tabId);
    pageDiv.innerHTML = '<div id="nameGenContainer" style="height:100%;"></div>';
    pagesContainer.appendChild(pageDiv);
    
    renderNameGen();
    
    switchToTab(tabId);
    var sidebar = document.querySelector('.sidebar-menu');
    if (sidebar) sidebar.style.display = 'none';
}

function closeNameGenPanel() {
    closeTab('namegen_panel');
    var sidebar = document.querySelector('.sidebar-menu');
    if (sidebar) sidebar.style.display = 'flex';
}

// ========== 导出 ==========

window.openNameGenPanel = openNameGenPanel;
window.closeNameGenPanel = closeNameGenPanel;
window.nameGenData = nameGenData;

document.addEventListener('DOMContentLoaded', function() {
    var namegenTool = document.querySelector('.sidebar-tool-item[data-tool="namegen"]');
    if (namegenTool) {
        namegenTool.onclick = function() {
            if (typeof openNameGenPanel === 'function') {
                openNameGenPanel();
            } else {
                window.open('html/namegen.html', '_blank');
            }
        };
    }
});

// ========== 起名生成器侧边栏模式 ==========

function openNameGenSidebar() {
    if (typeof openToolSidebar === 'function') {
        openToolSidebar('namegen');
    } else {
        window.open('html/namegen.html', '_blank', 'width=1200,height=800,resizable=yes');
    }
}

// ========== 独立面板：注入同一套词库与生成逻辑 ==========

// 独立窗口是另一份 document，无法直接调用主窗口函数，
// 这里把词库与生成函数序列化成脚本注入，避免维护第二份生成逻辑。
function buildNameGenRuntimeScript() {
    var consts = [
        ['nameGenTypes', nameGenTypes],
        ['nameGenExamples', nameGenExamples],
        ['nameGenChars', nameGenChars],
        ['commonSurnames', commonSurnames],
        ['doubleSurnames', doubleSurnames],
        ['nameGenMonsterBanks', nameGenMonsterBanks],
        ['nameGenArtifactBanks', nameGenArtifactBanks],
        ['nameGenPlaceBanks', nameGenPlaceBanks],
        ['nameGenSkillBanks', nameGenSkillBanks],
        ['nameGenSectBanks', nameGenSectBanks]
    ];
    var fns = [
        ensureNameGenDefaults,
        getNameGenType,
        isPersonType,
        nameGenTypeLabel,
        nameGenOptionBtn,
        renderNameGenTypeGroup,
        renderNameGenTypeOptions,
        bindNameGenTypeOptionEvents,
        refreshNameGenTypeUI,
        setNameGenType,
        nameGenPick,
        nameGenPickExcept,
        nameGenDedup,
        applyNameGenRequirement,
        generatePersonName,
        generateMonsterName,
        generateArtifactName,
        generatePlaceName,
        generateSkillName,
        generateSectName,
        generateName
    ];
    var src = '';
    for (var i = 0; i < consts.length; i++) {
        src += 'var ' + consts[i][0] + ' = ' + JSON.stringify(consts[i][1]) + ';\n';
    }
    for (var j = 0; j < fns.length; j++) {
        src += fns[j].toString() + '\n';
    }
    return src;
}

function openNameGenInNewWindow() {
    // 关闭浮动面板
    if (typeof closeNameGenFloatingPanel === 'function') {
        closeNameGenFloatingPanel();
    }
    
    // 确保设置已加载
    loadNameGenSettings();
    
    // ========== 获取主题和自定义背景 ==========
    // ===== 主题 + 自定义背景（统一由 js/panel-window.js 提供，9 个模块共用） =====
    var panelTheme = getPanelTheme();
    var currentTheme = panelTheme.name;
    var customBgImage = panelTheme.customBgImage;
    var customBgOpacity = panelTheme.customBgOpacity;
    var c = panelTheme.colors;
    var isDark = panelTheme.isDark;
    var isOpen = panelTheme.isOpen;
    var hasCustomBg = panelTheme.hasCustomBg;
    var bgStyle = panelTheme.bgStyle;
    
    // 序列化数据
    var dataJson = JSON.stringify(nameGenData);
    var bookId = currentBookId || 'global';
    
    var html = `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>✏️ 起名生成器 - 全屏编辑</title>
    <style>
        * { margin:0; padding:0; box-sizing:border-box; }
        body { font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; ${hasCustomBg ? bgStyle : 'background:' + c.bg + ';'} height:100vh; overflow:hidden; color:${c.text}; position:relative; }
        ${hasCustomBg ? `
        body::before {
            content: '';
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: rgba(0,0,0,0.3);
            z-index: 0;
            pointer-events: none;
        }
        .namegen-container { position:relative; z-index:1; }
        ` : ''}
        .namegen-container { display:flex; height:100vh; width:100%; ${isOpen ? 'gap:12px;padding:12px;' : ''} }
        .namegen-sidebar { width:320px; min-width:240px; max-width:400px; background:${hasCustomBg ? 'rgba(0,0,0,0.5)' : c.panel}; backdrop-filter:blur(20px); border-right:1px solid ${c.border}; display:flex; flex-direction:column; flex-shrink:0; overflow-y:auto; padding:16px; ${isOpen ? 'border-radius:20px;border:1px solid rgba(255,255,255,0.15);margin:0;' : ''} }
        ${hasCustomBg && isDark ? `
        .namegen-sidebar { background:rgba(0,0,0,0.6); }
        .namegen-result { background:rgba(0,0,0,0.5); }
        ` : ''}
        .namegen-sidebar .title { display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; font-weight:600; font-size:16px; color:${c.text}; }
        .namegen-sidebar .title button { background:none; border:none; cursor:pointer; font-size:16px; color:${c.textSecondary}; }
        .namegen-sidebar .section { margin-bottom:12px; }
        .namegen-sidebar .section-label { font-size:12px; color:${c.textSecondary}; margin-bottom:4px; }
        .namegen-sidebar .btn-group { display:flex; gap:6px; flex-wrap:wrap; }
        .namegen-sidebar .btn-group button { padding:4px 14px; border:none; border-radius:20px; cursor:pointer; font-size:13px; background:${isDark ? 'rgba(255,255,255,0.08)' : '#f0f0f0'}; color:${c.text}; }
        .namegen-sidebar .btn-group button.active { background:#9b784e; color:white; }
        .namegen-sidebar input[type="text"] { width:100%; padding:4px 8px; border:1px solid ${c.border}; border-radius:6px; font-size:12px; background:${hasCustomBg ? 'rgba(255,255,255,0.15)' : 'rgba(255,255,255,0.5)'}; color:${c.text}; margin-top:6px; }
        .namegen-sidebar input[type="text"]::placeholder { color:${hasCustomBg ? 'rgba(255,255,255,0.5)' : c.textSecondary}; }
        .namegen-sidebar .generate-row { display:flex; gap:8px; margin-top:auto; }
        .namegen-sidebar .generate-row .gen-btn { flex:1; padding:10px; background:#9b784e; color:white; border:none; border-radius:8px; cursor:pointer; font-size:14px; font-weight:600; }
        .namegen-sidebar .generate-row .fav-btn { padding:10px 12px; background:${isDark ? 'rgba(255,255,255,0.08)' : '#f0f0f0'}; border:none; border-radius:8px; cursor:pointer; font-size:16px; color:${c.text}; }
        .namegen-result { flex:1; display:flex; flex-direction:column; background:${hasCustomBg ? 'rgba(0,0,0,0.4)' : c.panel}; backdrop-filter:blur(16px); overflow:hidden; padding:20px; ${isOpen ? 'border-radius:20px;border:1px solid rgba(255,255,255,0.15);' : ''} }
        .namegen-result .result-display { text-align:center; padding:20px 0; border-bottom:1px solid ${c.border}; }
        .namegen-result .result-display .name { font-size:48px; font-weight:800; letter-spacing:4px; color:${c.text}; }
        .namegen-result .result-display .hint { font-size:12px; color:${c.textSecondary}; margin-top:8px; }
        .namegen-result .favorites { flex:1; overflow-y:auto; padding:16px 0; }
        .namegen-result .favorites .label { font-size:13px; color:${c.textSecondary}; margin-bottom:12px; }
        .namegen-result .favorites .list { display:flex; flex-wrap:wrap; gap:8px; }
        .namegen-result .favorites .list .item { padding:4px 12px; background:rgba(155,120,78,0.15); border-radius:20px; font-size:13px; cursor:pointer; transition:background 0.2s; color:${c.text}; }
        .namegen-result .favorites .list .item:hover { background:rgba(155,120,78,0.3); }
        .namegen-result .bottom-actions { padding-top:12px; border-top:1px solid ${c.border}; display:flex; gap:8px; }
        .namegen-result .bottom-actions button { padding:6px 12px; border:none; border-radius:6px; cursor:pointer; font-size:12px; }
        .namegen-result .bottom-actions .clear { background:#dc3545; color:white; }
        .namegen-result .bottom-actions .copy { background:${isDark ? 'rgba(255,255,255,0.15)' : '#6c757d'}; color:white; }
        ::-webkit-scrollbar { width:6px; height:6px; }
        ::-webkit-scrollbar-thumb { background:${isDark ? 'rgba(255,255,255,0.2)' : 'rgba(136,136,136,0.4)'}; border-radius:3px; }
        ::-webkit-scrollbar-track { background:transparent; }
        ${hasCustomBg ? `
        .namegen-sidebar .title { color:#fff; }
        .namegen-sidebar .title button { color:rgba(255,255,255,0.7); }
        .namegen-result .result-display .name { color:#fff; }
        .namegen-result .result-display .hint { color:rgba(255,255,255,0.7); }
        .namegen-result .favorites .label { color:rgba(255,255,255,0.7); }
        .namegen-result .favorites .list .item { color:#fff; background:rgba(255,255,255,0.1); }
        .namegen-result .favorites .list .item:hover { background:rgba(255,255,255,0.2); }
        .namegen-sidebar .section-label { color:rgba(255,255,255,0.7); }
        .namegen-sidebar .btn-group button { color:#fff; background:rgba(255,255,255,0.1); }
        .namegen-sidebar .btn-group button.active { background:#9b784e; }
        .namegen-sidebar input[type="text"] { color:#fff; border-color:rgba(255,255,255,0.2); }
        .namegen-sidebar input[type="text"]::placeholder { color:rgba(255,255,255,0.5); }
        .namegen-sidebar .generate-row .fav-btn { color:#fff; background:rgba(255,255,255,0.1); }
        ` : ''}
    </style>
</head>
<body>
<div class="namegen-container">
    <div class="namegen-sidebar">
        <div class="title">
            <span>✏️ 起名生成器</span>
            <button id="nameGenCloseBtn">✕</button>
        </div>
        <div class="section">
            <div class="section-label">🏷 类型</div>
            <div class="btn-group" id="nameGenTypeGroup">
                ${renderNameGenTypeGroup(false)}
            </div>
        </div>
        <div class="namegen-person-options" data-compact="0">
        <div class="section">
            <div class="section-label">📖 字数（不含姓氏）</div>
            <div class="btn-group" id="nameGenLengthGroup">
                ${['1','2','3','不限'].map(function(len) {
                    var active = (len === nameGenData.wordLength) ? 'active' : '';
                    return '<button data-len="' + len + '" class="' + active + '">' + len + '</button>';
                }).join('')}
            </div>
        </div>
        <div class="section">
            <div class="section-label">👤 姓氏</div>
            <div class="btn-group" id="nameGenModeGroup">
                ${['none','single','double'].map(function(mode) {
                    var active = (mode === nameGenData.surnameMode) ? 'active' : '';
                    var label = mode === 'none' ? '无姓' : (mode === 'single' ? '单姓' : '复姓');
                    return '<button data-mode="' + mode + '" class="' + active + '">' + label + '</button>';
                }).join('')}
            </div>
            <input type="text" id="nameGenCustomSurname" placeholder="自定义姓氏" value="${nameGenData.customSurname || ''}">
        </div>
        <div class="section">
            <div class="section-label">⚧ 性别倾向</div>
            <div class="btn-group" id="nameGenGenderGroup">
                ${['all','男','女','中性'].map(function(g) {
                    var active = (g === nameGenData.genderPref) ? 'active' : '';
                    return '<button data-gender="' + g + '" class="' + active + '">' + g + '</button>';
                }).join('')}
            </div>
        </div>
        <div class="section">
            <div class="section-label">🎭 主题偏好</div>
            <div class="btn-group" style="gap:8px;">
                ${['道具','装备','怪物'].map(function(t) {
                    var checked = nameGenData.themePrefs[t] ? 'checked' : '';
                    return '<label style="font-size:12px; display:flex; align-items:center; gap:4px; background:' + (isDark ? 'rgba(255,255,255,0.06)' : '#f0f0f0') + '; padding:2px 10px; border-radius:20px; cursor:pointer; color:${c.text};"><input type="checkbox" data-theme="' + t + '" ' + checked + '> ' + t + '</label>';
                }).join('')}
            </div>
        </div>
        </div><!-- /人物专属选项 -->
        <div class="namegen-extra-options" data-compact="0"></div>
        <div class="section">
            <div class="section-label">📝 特殊要求</div>
            <input type="text" id="nameGenRequirement" placeholder="如：带'剑'字、古风风格..." value="${nameGenData.requirement || ''}">
        </div>
        <div class="generate-row">
            <button class="gen-btn" id="nameGenGenerateBtn">🎲 随机生成</button>
            <button class="fav-btn" id="nameGenFavoriteBtn">⭐</button>
        </div>
    </div>
    <div class="namegen-result">
        <div class="result-display">
            <div class="name" id="nameGenResult">妙笔生花</div>
            <div class="hint">✨ 点击"随机生成"获取灵感</div>
        </div>
        <div class="favorites">
            <div class="label">⭐ 收藏列表</div>
            <div class="list" id="nameGenFavoriteList"></div>
            <div style="font-size:11px; color:${c.textSecondary}; margin-top:12px;">💡 点击收藏的名字可复制到剪贴板</div>
        </div>
        <div class="bottom-actions">
            <button class="clear" id="nameGenClearFavoritesBtn">清空收藏</button>
            <button class="copy" id="nameGenCopyResultBtn">📋 复制结果</button>
        </div>
    </div>
</div>
<script>
var nameGenData = ${dataJson};
var currentBookId = ${bookId};

function saveNameGenSettings() {
    var key = 'openwrite_namegen_' + (currentBookId || 'global');
    localStorage.setItem(key, JSON.stringify(nameGenData));
    if (window.WPSPanel) { try { window.WPSPanel.notify('namegen', nameGenData); } catch(e) {} }
}
// 词库与生成逻辑由主窗口注入，保证三处渲染共用同一套代码
${buildNameGenRuntimeScript()}
ensureNameGenDefaults();
function renderFavorites() {
    var container = document.getElementById('nameGenFavoriteList');
    if (!container) return;
    if (nameGenData.favoriteChars.length === 0) {
        container.innerHTML = '<div style="color:#ccc; font-size:12px;">暂无收藏</div>';
        return;
    }
    container.innerHTML = '';
    nameGenData.favoriteChars.forEach(function(name) {
        var span = document.createElement('span');
        span.className = 'item';
        span.textContent = name;
        span.onclick = function() {
            navigator.clipboard.writeText(name).then(function() {
                alert('已复制：' + name);
            }).catch(function() {
                var textarea = document.createElement('textarea');
                textarea.value = name;
                document.body.appendChild(textarea);
                textarea.select();
                document.execCommand('copy');
                document.body.removeChild(textarea);
                alert('已复制：' + name);
            });
        };
        container.appendChild(span);
    });
}
document.getElementById('nameGenCloseBtn').onclick = function() { window.close(); };
document.querySelectorAll('[data-ngType]').forEach(function(btn) {
    btn.onclick = function() { setNameGenType(this.getAttribute('data-ngType')); };
});
document.querySelectorAll('#nameGenLengthGroup button').forEach(function(btn) {
    btn.onclick = function() {
        document.querySelectorAll('#nameGenLengthGroup button').forEach(function(b) { b.classList.remove('active'); b.style.background = '#f0f0f0'; b.style.color = ''; });
        this.classList.add('active'); this.style.background = '#9b784e'; this.style.color = 'white';
        nameGenData.wordLength = this.getAttribute('data-len');
        saveNameGenSettings();
    };
});
document.querySelectorAll('#nameGenModeGroup button').forEach(function(btn) {
    btn.onclick = function() {
        document.querySelectorAll('#nameGenModeGroup button').forEach(function(b) { b.classList.remove('active'); b.style.background = '#f0f0f0'; b.style.color = ''; });
        this.classList.add('active'); this.style.background = '#9b784e'; this.style.color = 'white';
        nameGenData.surnameMode = this.getAttribute('data-mode');
        saveNameGenSettings();
    };
});
document.querySelectorAll('#nameGenGenderGroup button').forEach(function(btn) {
    btn.onclick = function() {
        document.querySelectorAll('#nameGenGenderGroup button').forEach(function(b) { b.classList.remove('active'); b.style.background = '#f0f0f0'; b.style.color = ''; });
        this.classList.add('active'); this.style.background = '#9b784e'; this.style.color = 'white';
        nameGenData.genderPref = this.getAttribute('data-gender');
        saveNameGenSettings();
    };
});
document.getElementById('nameGenCustomSurname').oninput = function() {
    nameGenData.customSurname = this.value;
    saveNameGenSettings();
};
document.querySelectorAll('[data-theme]').forEach(function(cb) {
    cb.onchange = function() {
        nameGenData.themePrefs[this.getAttribute('data-theme')] = this.checked;
        saveNameGenSettings();
    };
});
document.getElementById('nameGenRequirement').oninput = function() {
    nameGenData.requirement = this.value;
    saveNameGenSettings();
};
document.getElementById('nameGenGenerateBtn').onclick = function() {
    var name = generateName();
    var resultEl = document.getElementById('nameGenResult');
    resultEl.textContent = name;
    resultEl.style.transition = 'transform 0.2s';
    resultEl.style.transform = 'scale(1.1)';
    setTimeout(function() { resultEl.style.transform = 'scale(1)'; }, 200);
};
document.getElementById('nameGenFavoriteBtn').onclick = function() {
    var name = document.getElementById('nameGenResult').textContent;
    if (name && name !== '妙笔生花' && nameGenData.favoriteChars.indexOf(name) === -1) {
        nameGenData.favoriteChars.push(name);
        nameGenData.favoriteTypes[name] = getNameGenType();
        saveNameGenSettings();
        renderFavorites();
    } else if (nameGenData.favoriteChars.indexOf(name) !== -1) {
        alert('已收藏过这个名字');
    } else {
        alert('请先生成一个名字');
    }
};
document.getElementById('nameGenClearFavoritesBtn').onclick = function() {
    if (confirm('确定清空所有收藏吗？')) {
        nameGenData.favoriteChars = [];
        nameGenData.favoriteTypes = {};
        saveNameGenSettings();
        renderFavorites();
    }
};
document.getElementById('nameGenCopyResultBtn').onclick = function() {
    var name = document.getElementById('nameGenResult').textContent;
    if (name && name !== '妙笔生花') {
        navigator.clipboard.writeText(name).then(function() {
            alert('已复制：' + name);
        }).catch(function() {
            var textarea = document.createElement('textarea');
            textarea.value = name;
            document.body.appendChild(textarea);
            textarea.select();
            document.execCommand('copy');
            document.body.removeChild(textarea);
            alert('已复制：' + name);
        });
    } else {
        alert('请先生成一个名字');
    }
};
document.addEventListener('keydown', function(e) {
    if (e.key === 'Enter' && document.activeElement && 
        (document.activeElement.id === 'nameGenRequirement' || 
         document.activeElement.id === 'nameGenCustomSurname')) {
        document.getElementById('nameGenGenerateBtn').click();
    }
});
renderFavorites();
refreshNameGenTypeUI();
console.log('起名生成器独立窗口已打开');
<\/script>
</body>
</html>`;
    
    openPanelWindow({ name: 'namegen', html: html, width: 1200, height: 800 });
}
// ========== 起名生成器紧凑模式（侧边栏） ==========

function renderCompactNameGenPanel() {
    return `
        <div style="display:flex;flex-direction:column;height:100%;width:100%;">
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 14px;border-bottom:1px solid var(--border-color, rgba(0,0,0,0.08));flex-shrink:0;">
                <span style="font-weight:600;font-size:14px;">✏️ 起名</span>
                <div style="display:flex;gap:4px;">
                    <button id="compactNameGenExpandBtn" title="新窗口打开" style="background:none;border:none;cursor:pointer;font-size:14px;padding:2px 8px;border-radius:4px;">⤢</button>
                    <button id="compactNameGenCloseBtn" title="关闭面板" style="background:none;border:none;cursor:pointer;font-size:14px;padding:2px 8px;border-radius:4px;">✕</button>
                </div>
            </div>
            <div style="padding:12px;flex-shrink:0;">
                <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
                    ${renderNameGenTypeGroup(true)}
                </div>
                <div class="namegen-person-options" data-compact="1">
                <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
                    ${['1','2','3','不限'].map(function(len) {
                        var active = (len === nameGenData.wordLength) ? 'background:#9b784e;color:white;' : 'background:#f0f0f0;';
                        return '<button data-cLen="' + len + '" style="padding:2px 10px;border:none;border-radius:14px;cursor:pointer;font-size:11px;' + active + '">' + len + '字</button>';
                    }).join('')}
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
                    ${['none','single','double'].map(function(mode) {
                        var active = (mode === nameGenData.surnameMode) ? 'background:#9b784e;color:white;' : 'background:#f0f0f0;';
                        var label = mode === 'none' ? '无姓' : (mode === 'single' ? '单姓' : '复姓');
                        return '<button data-cMode="' + mode + '" style="padding:2px 10px;border:none;border-radius:14px;cursor:pointer;font-size:11px;' + active + '">' + label + '</button>';
                    }).join('')}
                </div>
                <div style="display:flex;gap:8px;">
                    <input type="text" id="compactNameGenSurname" placeholder="自定义姓氏" value="${nameGenData.customSurname || ''}" style="flex:1;padding:4px 8px;border:1px solid #ddd;border-radius:6px;font-size:12px;background:transparent;color:var(--text-color, #333);">
                    <button id="compactNameGenGenerateBtn" style="padding:4px 14px;background:#9b784e;color:white;border:none;border-radius:6px;cursor:pointer;font-size:12px;">起名</button>
                </div>
                </div><!-- /人物专属选项 -->
                <div class="namegen-extra-options" data-compact="1" style="margin-top:8px;"></div>
                <div style="text-align:center;padding:8px 0;font-size:22px;font-weight:700;color:var(--text-color, #333);letter-spacing:2px;" id="compactNameGenResult">妙笔生花</div>
            </div>
            <div style="flex:1;overflow-y:auto;padding:0 12px 12px 12px;">
                <div style="font-size:11px;color:#888;margin-bottom:6px;">⭐ 收藏</div>
                <div id="compactNameGenFavorites" style="display:flex;flex-wrap:wrap;gap:6px;"></div>
            </div>
        </div>
    `;
}

function renderCompactNameGenFavorites() {
    var container = document.getElementById('compactNameGenFavorites');
    if (!container) return;
    
    if (nameGenData.favoriteChars.length === 0) {
        container.innerHTML = '<div style="color:#ccc;font-size:11px;">暂无收藏</div>';
        return;
    }
    
    container.innerHTML = '';
    nameGenData.favoriteChars.forEach(function(name) {
        var span = document.createElement('span');
        span.style.cssText = 'padding:2px 10px;background:rgba(155,120,78,0.15);border-radius:14px;font-size:12px;cursor:pointer;transition:background 0.2s;';
        span.textContent = name;
        var favType = nameGenData.favoriteTypes && nameGenData.favoriteTypes[name];
        if (favType) span.title = nameGenTypeLabel(favType);
        span.onclick = function() {
            navigator.clipboard.writeText(name).then(function() {
                alert('已复制：' + name);
            }).catch(function() {
                var textarea = document.createElement('textarea');
                textarea.value = name;
                document.body.appendChild(textarea);
                textarea.select();
                document.execCommand('copy');
                document.body.removeChild(textarea);
                alert('已复制：' + name);
            });
        };
        container.appendChild(span);
    });
}

function bindCompactNameGenEvents() {
    console.log('绑定起名事件...');
    
    // 类型选择
    document.querySelectorAll('[data-ngType]').forEach(function(btn) {
        btn.onclick = function() {
            setNameGenType(this.getAttribute('data-ngType'));
        };
    });
    
    // 长度选择
    var lenBtns = document.querySelectorAll('[data-cLen]');
    if (lenBtns.length > 0) {
        lenBtns.forEach(function(btn) {
            btn.onclick = function() {
                document.querySelectorAll('[data-cLen]').forEach(function(b) {
                    b.style.background = '#f0f0f0';
                    b.style.color = '';
                });
                this.style.background = '#9b784e';
                this.style.color = 'white';
                nameGenData.wordLength = this.getAttribute('data-cLen');
                saveNameGenSettings();
            };
        });
    } else {
        console.warn('data-cLen 按钮不存在');
    }
    
    // 姓氏模式
    var modeBtns = document.querySelectorAll('[data-cMode]');
    if (modeBtns.length > 0) {
        modeBtns.forEach(function(btn) {
            btn.onclick = function() {
                document.querySelectorAll('[data-cMode]').forEach(function(b) {
                    b.style.background = '#f0f0f0';
                    b.style.color = '';
                });
                this.style.background = '#9b784e';
                this.style.color = 'white';
                nameGenData.surnameMode = this.getAttribute('data-cMode');
                saveNameGenSettings();
            };
        });
    } else {
        console.warn('data-cMode 按钮不存在');
    }
    
    // 自定义姓氏
    var surnameInput = document.getElementById('compactNameGenSurname');
    if (surnameInput) {
        surnameInput.oninput = function() {
            nameGenData.customSurname = this.value;
            saveNameGenSettings();
        };
    } else {
        console.warn('compactNameGenSurname 输入框不存在');
    }
    
    // 生成
    var generateBtn = document.getElementById('compactNameGenGenerateBtn');
    if (generateBtn) {
        generateBtn.onclick = function() {
            var name = generateName();
            var resultEl = document.getElementById('compactNameGenResult');
            if (resultEl) {
                resultEl.textContent = name;
                // 点击名字收藏
                resultEl.onclick = function() {
                    var name = this.textContent;
                    if (name && name !== '妙笔生花' && nameGenData.favoriteChars.indexOf(name) === -1) {
                        nameGenData.favoriteChars.push(name);
                        nameGenData.favoriteTypes[name] = getNameGenType();
                        saveNameGenSettings();
                        renderCompactNameGenFavorites();
                        alert('已收藏：' + name);
                    } else if (nameGenData.favoriteChars.indexOf(name) !== -1) {
                        alert('已收藏过这个名字');
                    } else {
                        alert('请先生成一个名字');
                    }
                };
            }
        };
    } else {
        console.warn('compactNameGenGenerateBtn 按钮不存在');
    }
    
    // 展开 - 使用 openNameGenInNewWindow
    var nameGenExpandBtn = document.getElementById('compactNameGenExpandBtn');
    if (nameGenExpandBtn) {
        nameGenExpandBtn.onclick = function() {
            openNameGenInNewWindow();
        };
    } else {
        console.warn('compactNameGenExpandBtn 按钮不存在');
    }
    
    // 关闭
    var closeBtn = document.getElementById('compactNameGenCloseBtn');
    if (closeBtn) {
        closeBtn.onclick = function() {
            if (typeof closeFloatingPanel === 'function') {
                closeFloatingPanel();
            }
        };
    } else {
        console.warn('compactNameGenCloseBtn 按钮不存在');
    }
    
    // 按当前类型显示对应选项
    refreshNameGenTypeUI();
    
    console.log('起名事件绑定完成');
}
// 导出
window.openNameGenSidebar = openNameGenSidebar;
window.openNameGenInNewWindow = openNameGenInNewWindow;

console.log('起名生成器侧边栏函数已注册');
console.log('起名生成器工具已加载');
console.log('✅ namegen.js 已加载，renderCompactNameGenPanel 存在:', typeof renderCompactNameGenPanel === 'function');
console.log('✅ loadNameGenSettings 存在:', typeof loadNameGenSettings === 'function');