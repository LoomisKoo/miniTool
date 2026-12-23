/*!
 * xhs-chrome.js — 统一顶栏 + 更多好玩（Playbook §4.7 / §3.4）
 *
 *   XhsChrome.mount({
 *     title: '',                 // 顶栏一律不显示工具名（可省略）
 *     currentId: 'wash-pig',
 *     onSettings: fn,
 *     onShare: fn,
 *     followSoft: true,          // 新壳：胶囊左侧作者入口（头像+短名；拉起分享并直接开更多好玩）
 *     autoShare: true,           // 默认开；整蛊/助眠等传 false，或 html data-xhs-auto-share="0"
 *     games: [...]               // 可选覆盖目录
 *   })
 */
(function (global) {
  'use strict';

  if (!global || global.XhsChrome) return;

  var ICON_BASE = './assets/more-icons/';
  var GUIDE_BASE = './assets/guide/';
  var CHROME_ICON_BASE = './assets/chrome-icons/';
  /* 作者资料无平台读取接口；与引导第 2 步截图保持同一人 */
  var DEFAULT_AUTHOR = {
    name: 'MR.古歌',
    bio: 'AI深度玩家 | coding · 视觉创作 · 产品设计\nApp/小工具/web 多平台创作者',
    avatar: CHROME_ICON_BASE + 'author.jpg'
  };
  /* 共用引导图：新旧壳暂共用一套；有旧壳专图时再拆 old */
  var DEFAULT_GUIDE_IMAGES = {
    new: [
      GUIDE_BASE + 'step1-capsule.png',
      GUIDE_BASE + 'step2-author.png',
      GUIDE_BASE + 'step3-works.jpg'
    ],
    old: [
      GUIDE_BASE + 'step1-capsule.png',
      GUIDE_BASE + 'step2-author.png',
      GUIDE_BASE + 'step3-works.jpg'
    ]
  };
  /* 更多游戏：已发布目录全量展示；图标必须本地打包，不能拉远程图 */
  var MORE_CATS = ['全部', '解压', '创作', '挑战', '经营', '测试'];
  var WISH_MASK_ID = 'xhsWishMask';
  var WISH_LISTS = [
    { sel: '.skin-grid', kind: 'skin' },
    { sel: '.dress-grid', kind: 'skin' },
    { sel: '.dress-row', kind: 'skin' },
    { sel: '#skinRow', kind: 'skin' },
    { sel: '#colorRow', kind: 'skin' },
    { sel: '#catGrid', kind: 'skin' },
    { sel: '#wardrobe-grid', kind: 'accessory' },
    { sel: '#dressBody', kind: 'accessory' },
    { sel: '.dress-shelf', kind: 'accessory' },
    { sel: '#accGrid', kind: 'accessory' },
    { sel: '#charm-strip', kind: 'accessory' },
    { sel: '#charm-grid', kind: 'accessory' },
    { sel: '.level-list', kind: 'level' },
    { sel: '#levelList', kind: 'level' },
    { sel: '#levels-scroll', kind: 'level' },
    { sel: '#theme-grid', kind: 'theme' },
    { sel: '.theme-grid', kind: 'theme' },
    { sel: '#theme-chips', kind: 'theme' },
    { sel: '#themeRow', kind: 'theme' },
    { sel: '#theme-row', kind: 'theme' },
    { sel: '#themeList', kind: 'theme' },
    { sel: '#tray-menu-list', kind: 'theme' },
    { sel: '.skin-row', kind: 'skin' }
  ];
  var WISH_KIND_LABEL = {
    skin: '许愿新皮肤',
    accessory: '许愿新配件',
    level: '许愿新关卡',
    theme: '许愿新主题'
  };
  var WISH_KIND_HINT = {
    skin: '想看的新皮肤，选一句',
    accessory: '想看的新配件，选一句',
    level: '想看的新关卡，选一句',
    theme: '想看的新主题，选一句',
    more: '想看的新玩法，选一句'
  };
  var WISH_SHARED = [
    { chip: '新游戏', topic: '新的小游戏' },
    { chip: '新玩法', topic: '一种新玩法' }
  ];
  var WISH_BY_CAT = {
    '解压': [
      { chip: '新关卡', topic: '新关卡' },
      { chip: '新音效', topic: '新音效' },
      { chip: '新皮肤', topic: '一套新皮肤' }
    ],
    '创作': [
      { chip: '新模板', topic: '新模板' },
      { chip: '新贴纸', topic: '新贴纸' },
      { chip: '新配色', topic: '新配色' }
    ],
    '挑战': [
      { chip: '新难度', topic: '新难度' },
      { chip: '新关卡', topic: '新关卡' },
      { chip: '新道具', topic: '新道具' }
    ],
    '经营': [
      { chip: '新装修', topic: '新装修' },
      { chip: '新客人', topic: '新客人' },
      { chip: '新商品', topic: '新商品' }
    ],
    '测试': [
      { chip: '新题目', topic: '新题目' },
      { chip: '新结果', topic: '新的结果卡' }
    ]
  };
  var WISH_BY_KIND = {
    skin: [
      { chip: '新皮肤', topic: '一套新皮肤' },
      { chip: '新配色', topic: '新配色' },
      { chip: '新造型', topic: '新造型' }
    ],
    accessory: [
      { chip: '新配件', topic: '新配件' },
      { chip: '新配色', topic: '新配色' },
      { chip: '新造型', topic: '新造型' }
    ],
    theme: [
      { chip: '新主题', topic: '新主题' },
      { chip: '新配色', topic: '新配色' },
      { chip: '新背景', topic: '新背景' }
    ],
    level: [
      { chip: '新关卡', topic: '新关卡' },
      { chip: '新难度', topic: '新难度' },
      { chip: '新道具', topic: '新道具' }
    ]
  };
  var chromeOpts = {};
  var wishWatchStarted = false;
  var RANK_GAMES = [
    { id: 'brulee-crack', appId: '6b2a96a8bdb4550015601f2f', name: '焦糖敲敲', blurb: '喷枪烤出焦糖壳，敲碎超解压', short: '敲碎那层壳', cat: '解压', plays: 0, icon: ICON_BASE + 'brulee-crack.jpg' },
    { id: 'winter-tangyuan', appId: '6b2a82523d72ae00152524cc', name: '热乎汤圆饺', blurb: '盛一碗热乎汤圆饺', short: '一碗就暖了', cat: '创作', plays: 0, icon: ICON_BASE + 'winter-tangyuan.jpg' },
    { id: 'rose-pawnshop', appId: '6b168abc8eb4360015024f18', name: '玫瑰典当行', blurb: '看准真假，开对当价，守信', short: '开对这一单', cat: '经营', plays: 89100, icon: ICON_BASE + 'rose-pawnshop.jpg' },
    { id: 'idol-agency', appId: '6ad09cfcf919cc001505c9f5', name: '造星计划', blurb: '从新人到顶流，经营偶像公司', short: '从新人到顶流', cat: '经营', plays: 73900, icon: ICON_BASE + 'idol-agency.jpg' },
    { id: 'pluck-hair', appId: '6b06ffae3894b3001504d53d', name: '拔毛模拟器', blurb: '按住往外拖，越快叫越惨', short: '越快叫得越惨', cat: '解压', plays: 126400, icon: ICON_BASE + 'pluck-hair.jpg' },
    { id: 'tbbt-apartment-4a', appId: '6b292c91bdb455001560038d', name: '生活大爆炸公寓', blurb: '探索公寓内的彩蛋吧～', short: '彩蛋藏在屋里', cat: '挑战', plays: 0, icon: ICON_BASE + 'tbbt-apartment-4a.jpg' },
    { id: 'steal-cane', appId: '6b27bfa9bdb45500155fe65d', name: '甘蔗偷偷乐', blurb: '交门票偷蔗，被捉前全归你', short: '被捉之前快跑', cat: '挑战', plays: 0, icon: ICON_BASE + 'steal-cane.jpg' },
    { id: 'open-durian-lite', appId: '6b26bc30bdb45500155fd75e', name: '开心榴莲铺', blurb: '无限开榴莲盲盒，报恩还是报仇', short: '开出报恩还是仇', cat: '解压', plays: 0, icon: ICON_BASE + 'open-durian-lite.jpg' },
    { id: 'capy-yuzu', appId: '6b278a653d72ae001524e82d', name: '偷橘水豚', blurb: '趁柴犬没掀帘偷橘子吃吧～', short: '柴犬还没掀帘', cat: '挑战', plays: 0, icon: ICON_BASE + 'capy-yuzu.jpg' },
    { id: 'smash-bank', appId: '6b1e64a088c18f00150cf997', name: '猪猪存钱罐', blurb: '咋开存钱罐，获取金币和惊喜', short: '金币会蹦出来', cat: '解压', plays: 0, icon: ICON_BASE + 'smash-bank.jpg' },
    { id: 'symbian-phone', appId: '6b03ea2efae1a5001523fa57', name: '塞班时光机', blurb: '尘封旧机藏着怎样的青春故事', short: '旧机里的青春', cat: '创作', plays: 0, icon: ICON_BASE + 'symbian-phone.jpg' },
    { id: 'knock-muyu', appId: '6b0ea700261c1b0015ec6a4d', name: '敲敲木鱼', blurb: '敲一敲攒功德', short: '一下一下静下来', cat: '解压', plays: 0, icon: ICON_BASE + 'knock-muyu.jpg' },
    { id: 'color-atelier', appId: '6b240e9594feae0015e1ca92', name: '魔女秘药', blurb: '调出你的超能力秘药', short: '调出你的能力', cat: '创作', plays: 221300, icon: ICON_BASE + 'color-atelier.jpg' },
    { id: 'buffett-snowball', appId: '6b140c91fae1a500152461f4', name: '假如我是股神', blurb: '代入巴菲特测契合度', short: '你像不像巴菲特', cat: '测试', plays: 0, icon: ICON_BASE + 'buffett-snowball.jpg' },
    { id: 'food-map', appId: '6aa774c6c9ddbe001578f605', name: '美食地图', blurb: '地图上看懂各地美食', short: '各地味道在图上', cat: '创作', plays: 0, icon: ICON_BASE + 'food-map.jpg' },
    { id: 'wind-chime', appId: '6aa0de0832825500151ccb7d', name: '风铃物语', blurb: '指尖拨动风铃，叮当作响', short: '轻轻一拨就响', cat: '解压', plays: 0, icon: ICON_BASE + 'wind-chime.jpg' },
    { id: 'word-card-tale', appId: '6aeda4a9e38e0b0015b782cb', name: '词卡物语', blurb: '英语单词抽卡小游戏', short: '抽一张就记住', cat: '挑战', plays: 0, icon: ICON_BASE + 'word-card-tale.jpg' },
    { id: 'surname-fame', appId: '6b1e2aad88c18f00150cf4ae', name: '同姓传人', blurb: '看看哪些名人和你同姓', short: '谁和你一个姓', cat: '创作', plays: 0, icon: ICON_BASE + 'surname-fame.jpg' },
    { id: 'make-it-rain', appId: '6b0ab692261c1b0015ec5353', name: '财神撒钱', blurb: '3D疯狂撒钱，黄金吐钞超解压', short: '黄金停不下来', cat: '解压', plays: 264200, icon: ICON_BASE + 'make-it-rain.jpg' },
    { id: 'meow-keyboard', appId: '6b0bf0018eb4360015020f55', name: '喵键盘', blurb: '3D捏键听麻将音', short: '麻将音停不下', cat: '解压', plays: 96800, icon: ICON_BASE + 'meow-keyboard.jpg' },
    { id: 'bite-popsicle', appId: '6b0eaa74fae1a50015243ffa', name: '融融冰棒', blurb: '按住融化收进罐子', short: '按住看它化掉', cat: '解压', plays: 114300, icon: ICON_BASE + 'bite-popsicle.jpg' },
    { id: 'meow-studio', appId: '6b0c06f7fae1a5001524303a', name: '呼噜猫', blurb: '3D捏猫换装闯关', short: '给猫换一身装', cat: '创作', plays: 135200, icon: ICON_BASE + 'meow-studio.jpg' },
    { id: 'gesture-christmas-tree', appId: '6b1534b93894b30015052de2', name: '极光圣诞树', blurb: '挥手下雪装扮晒片', short: '挥手就下雪', cat: '创作', plays: 148700, icon: ICON_BASE + 'gesture-christmas-tree.jpg' },
    { id: 'incense-timer', appId: '6a97e483ac2d1000153c4c2d', name: '焚香计时', blurb: '焚香倒计时，自选时长', short: '一炷香的安静', cat: '解压', plays: 0, icon: ICON_BASE + 'incense-timer.jpg' },
    { id: 'liti-shuhua', appId: '6ae5e3350c71ee0015d5f5fd', name: '立体书画', blurb: '一本会动的纸艺立体书', short: '纸页自己立起来', cat: '创作', plays: 0, icon: ICON_BASE + 'liti-shuhua.jpg' },
    { id: 'pixel-chop', appId: '6b1fa26415df2c0015af8821', name: '像素切切乐', blurb: '切像素方块，越切越清晰一起玩', short: '越切画面越清', cat: '挑战', plays: 0, icon: ICON_BASE + 'pixel-chop.jpg' },
    { id: 'paint-sling', appId: '6b1e290088c18f00150cf494', name: '钟摆泼画', blurb: '甩一下，泼出流体画', short: '一甩就是一幅画', cat: '创作', plays: 178400, icon: ICON_BASE + 'paint-sling.jpg' },
    { id: 'mochi-pet', appId: '6b0b7c223894b3001504f1f1', name: '软软团子屋', blurb: '比云吸猫还上头', short: '捏一下就上头', cat: '解压', plays: 81400, icon: ICON_BASE + 'mochi-pet.jpg' },
    { id: 'domino-fall', appId: '6b17780b261c1b0015eca1ad', name: '多米诺骨牌', blurb: '案台摆牌看连锁倒下', short: '一推倒一整排', cat: '解压', plays: 0, icon: ICON_BASE + 'domino-fall.jpg' },
    { id: 'cinema-seat', appId: '6ab4d28f78406200154b453f', name: '影厅模拟器', blurb: '体验不同影厅不同位置的观感', short: '这个座位值不值', cat: '测试', plays: 0, icon: ICON_BASE + 'cinema-seat.jpg' },
    { id: 'skip-splash', appId: '6b1bc93c8eb43600157dcb0d', name: '打水漂', blurb: '选石拖鞋，贴水甩连弹', short: '看能弹几下', cat: '挑战', plays: 0, icon: ICON_BASE + 'skip-splash.jpg' },
    { id: 'christmas-globe', appId: '6b04341f3894b3001504c3b0', name: '奇趣圣诞树', blurb: '装扮你的冬日童话', short: '装进一颗童话', cat: '创作', plays: 0, icon: ICON_BASE + 'christmas-globe.jpg' },
    { id: 'latte-art-3d', appId: '6b1fa7150eddc30015030727', name: '咖啡拉花', blurb: '指尖拉出3D拿铁', short: '奶泡慢慢成形', cat: '创作', plays: 192600, icon: ICON_BASE + 'latte-art-3d.jpg' },
    { id: 'panda-puzzle', appId: '6ab9d21a3f175e0015dd398f', name: '熊猫拼图', blurb: '你的照片，变成真 3D 拼图', short: '照片变成积木', cat: '创作', plays: 0, icon: ICON_BASE + 'panda-puzzle.jpg' },
    { id: 'leave-lab', appId: '6b129dcd3894b30015051f98', name: '请假研究所', blurb: '街机印假条，摸鱼开暴击', short: '假条盖出暴击', cat: '解压', plays: 0, icon: ICON_BASE + 'leave-lab.jpg' },
    { id: 'xingkong-jump', appId: '6a9cf954ea512a00157e0e95', name: '星空跳一跳', blurb: '跳一跳星空改良版', short: '再跳高一点点', cat: '挑战', plays: 0, icon: ICON_BASE + 'xingkong-jump.jpg' },
    { id: 'happy-scratch', appId: '6b08d6b63894b3001504e1ca', name: '财神刮刮乐', blurb: '模拟狂刮，暴富还是负债', short: '刮开是赚是亏', cat: '解压', plays: 247800, icon: ICON_BASE + 'happy-scratch.jpg' },
    { id: 'miss-lantern', appId: '6b152e3b53ca3e00150c8851', name: '星空灯', blurb: '写想念，放飞孔明灯', short: '把想念放上天', cat: '创作', plays: 66200, icon: ICON_BASE + 'miss-lantern.jpg' },
    { id: 'rabbit-bead', appId: '6a995507ddc4cf00159debf1', name: '兔格拼豆', blurb: '照片转拼豆色号图纸', short: '照片变成图纸', cat: '创作', plays: 0, icon: ICON_BASE + 'rabbit-bead.jpg' },
    { id: 'quote-draw', appId: '6b1fb2ea261c1b00150c19ba', name: '台词抽卡', blurb: '抽银幕金句，收藏晒海报', short: '抽到哪句金句', cat: '创作', plays: 0, icon: ICON_BASE + 'quote-draw.jpg' },
    { id: 'bubble-pop', appId: '6b02e433fae1a5001523f499', name: '捏泡泡', blurb: '点破换张限时冲分', short: '越点越停不下', cat: '解压', plays: 0, icon: ICON_BASE + 'bubble-pop.jpg' },
    { id: 'tidy-up', appId: '6b02b2563894b3001504b92f', name: '恰恰好收纳', blurb: '超解压的收纳小游戏', short: '刚好塞进去', cat: '解压', plays: 0, icon: ICON_BASE + 'tidy-up.jpg' },
    { id: 'crop-grid', appId: '6a993ed7344fae0015aa28da', name: '轻映', blurb: '图片裁切与多宫格分图', short: '一张图切九宫', cat: '创作', plays: 0, icon: ICON_BASE + 'crop-grid.jpg' },
    { id: 'find-animal', appId: '6affd943bddd0d00152622d2', name: '画中寻宠', blurb: '上传宠物照，在人群里找它', short: '它藏进人群了', cat: '挑战', plays: 0, icon: ICON_BASE + 'find-animal.jpg' },
    { id: 'love-rpi', appId: '6b26b640a0a2a200155fd274', name: '恋爱占有欲', blurb: '测你和恋人的占有欲与依恋', short: '你们谁更在意', cat: '测试', plays: 0, icon: ICON_BASE + 'love-rpi.jpg' },
    { id: 'mind-stage', appId: '6b26b6a5a0a2a200155fd27c', name: '心智年轮', blurb: '测测你此刻走到心智的第几阶', short: '你走到第几阶', cat: '测试', plays: 0, icon: ICON_BASE + 'mind-stage.jpg' },
    { id: 'ticket-stub', appId: '6ac7005048461a0015d9b8aa', name: '帧藏', blurb: '回忆做成票根，每一张都是珍藏', short: '把回忆做成票', cat: '创作', plays: 0, icon: ICON_BASE + 'ticket-stub.jpg' },
    { id: 'find-in-bag', appId: '6b02c64ffae1a5001523f35b', name: '翻包包', blurb: '堆叠寻物分类收纳', short: '东西埋在最底下', cat: '挑战', plays: 0, icon: ICON_BASE + 'find-in-bag.jpg' },
    { id: 'deerName', appId: '6aba6557b9c83900158b4c19', name: '仙鹿起名', blurb: '性格测出来，名字取出来', short: '先测再取名字', cat: '测试', plays: 0, icon: ICON_BASE + 'deerName.jpg' },
    { id: 'stamp-master', appId: '6afbacb4fe8f4b0015056112', name: '盖章大师', blurb: '八十年代办公室盖章员模拟器', short: '今天章盖齐了吗', cat: '创作', plays: 0, icon: ICON_BASE + 'stamp-master.jpg' },
    { id: 'buffet-breakeven', appId: '6b07af1353ca3e00150c326f', name: '自助回本模拟器', blurb: '我玩了一天都没吃回本', short: '吃得回本吗', cat: '挑战', plays: 286400, icon: ICON_BASE + 'buffet-breakeven.jpg' },
    { id: 'paper-lantern', appId: '6a9d730112d71a0015f86404', name: '纸灯夜航', blurb: '休闲小游戏，打发时间必备', short: '夜里放一盏灯', cat: '创作', plays: 0, icon: ICON_BASE + 'paper-lantern.jpg' },
    { id: 'life-ism', appId: '6b1bcd5e53ca3e001578c6b5', name: '主义人格', blurb: '生活选择题，测测你的底色派别', short: '你是哪一派', cat: '测试', plays: 0, icon: ICON_BASE + 'life-ism.jpg' },
    { id: 'cabbage-shred', appId: '6b180074fae1a500156a3360', name: '蔬菜刨刨乐', blurb: '左右搓丝，比谁堆得高', short: '看谁堆得更高', cat: '解压', plays: 0, icon: ICON_BASE + 'cabbage-shred.jpg' },
    { id: 'sleepy-meow', appId: '6b0ef5c83894b3001505080e', name: '寻找呆喵', blurb: '找出完全不动的那只呆喵', short: '哪只完全不动', cat: '挑战', plays: 0, icon: ICON_BASE + 'sleepy-meow.jpg' },
    { id: 'comment-workshop', appId: '6b1e1b77a80e840015f690d3', name: '期末评语', blurb: '一键写出不撞车评语', short: '写得不撞车', cat: '创作', plays: 0, icon: ICON_BASE + 'comment-workshop.jpg' },
    { id: 'meow-hotpot', appId: '6b24051494feae0015e1ca1d', name: '转转火锅', blurb: '模拟转转火锅，看你能否吃回本', short: '这锅吃得回本吗', cat: '挑战', plays: 161800, icon: ICON_BASE + 'meow-hotpot.jpg' },
    { id: 'just-right-pack', appId: '6afb1b29f6148000150b4537', name: '出餐大师', blurb: '模拟开店，接纳各种刁钻顾客', short: '刁客马上进店', cat: '经营', plays: 0, icon: ICON_BASE + 'just-right-pack.jpg' },
    { id: 'wash-pig', appId: '6b0c1a373894b3001504f60f', name: '洗猪大作战', blurb: '把脏小猪冲得粉嫩', short: '冲到粉粉的', cat: '解压', plays: 0, icon: ICON_BASE + 'wash-pig.jpg' },
    { id: 'who-takes-blame', appId: '6afbaa851f6b810015fd430d', name: '今天谁背锅', blurb: '5 个案子，揪出真背锅侠', short: '真凶就在五人里', cat: '挑战', plays: 0, icon: ICON_BASE + 'who-takes-blame.jpg' },
    { id: 'cut-just-right', appId: '6afae482261c190015807ed7', name: '端水大师', blurb: '奇形食物切8等份，比谁最公平', short: '切得够不够匀', cat: '挑战', plays: 107600, icon: ICON_BASE + 'cut-just-right.jpg' },
    { id: 'phone-back-diy', appId: '6af901350b1094001579fceb', name: '手机背面 DIY', blurb: '美化你的手机背面', short: '背面也要好看', cat: '创作', plays: 0, icon: ICON_BASE + 'phone-back-diy.jpg' },
    { id: 'pet-cat', appId: '6b07acf3261c1b0015ec3d23', name: '撸宠模拟器', blurb: '划过猫背，还能捋尾巴', short: '呼噜会越来越响', cat: '解压', plays: 0, icon: ICON_BASE + 'pet-cat.jpg' },
    { id: 'life-guide', appId: '6acc8d8085b4660015b6f856', name: '性价比人生指南', blurb: '省钱保命的677 条实用建议', short: '少花冤枉钱', cat: '创作', plays: 0, icon: ICON_BASE + 'life-guide.jpg' },
    { id: 'cat-license', appId: '6b058794fae1a50015240543', name: '铲屎官考核', blurb: '三十题看你怎么选', short: '你够格养猫吗', cat: '测试', plays: 0, icon: ICON_BASE + 'cat-license.jpg' },
    { id: 'baohongshu', appId: '6aa64bd98af69e00155023ac', name: '爆红书', blurb: '模拟爆红，看笔记从零涨到爆', short: '笔记从零涨爆', cat: '经营', plays: 206900, icon: ICON_BASE + 'baohongshu.jpg' },
    { id: 'neko-pillow', appId: '6b02d4ec3894b3001504baa0', name: '小猫入睡', blurb: '猫左右床上下过关', short: '哄它上床睡觉', cat: '挑战', plays: 0, icon: ICON_BASE + 'neko-pillow.jpg' },
    { id: 'peek-phone', appId: '6b02b13253ca3e00150c139a', name: '手机里的秘密', blurb: '沉浸式吃瓜推理游戏', short: '屏幕里有故事', cat: '挑战', plays: 0, icon: ICON_BASE + 'peek-phone.jpg' },
  ];

  function $(sel, root) {
    return (root || document).querySelector(sel);
  }

  function tool() {
    var x = global.xhs || global.$xhs;
    return (x && x.miniTool) || null;
  }

  function applyWindowInfo(info) {
    var root = document.documentElement;
    var mb = (info && info.menuButtons) || {};
    var safe = (info && info.safeArea) || {};
    var cap = mb.capsule;
    var hasCap = !!(cap && Number(cap.width) > 0 && Number(cap.height) > 0);
    var hasOldBtns = ['back', 'me', 'share'].some(function (k) {
      var r = mb[k];
      return !!(r && Number(r.width) > 0 && Number(r.height) > 0);
    });
    // 有胶囊 → 新版；无胶囊（老版独立钮或低版本未返回 capsule）→ 老版，避免挡住左上角系统返回钮
    var shell = hasCap ? 'new' : (hasOldBtns ? 'old' : (tool() ? 'old' : 'new'));
    root.setAttribute('data-xhs-shell', shell);

    var safeTop = Number(safe.top);
    if (!isFinite(safeTop)) safeTop = 0;
    var btnBottom = 0;
    var rects = [];
    if (hasCap) rects.push(cap);
    ['back', 'me', 'share'].forEach(function (k) {
      var r = mb[k];
      if (r && Number(r.width) > 0) rects.push(r);
    });
    rects.forEach(function (r) {
      var b = Number(r.bottom);
      var t = Number(r.top);
      if (isFinite(b)) btnBottom = Math.max(btnBottom, b);
      if (isFinite(t) && t > 0 && (!isFinite(Number(root.style.getPropertyValue('--xhs-btn-top'))) || true)) {
        /* keep */
      }
    });

    var padTop = Math.max(safeTop, hasCap ? Number(cap.top) || safeTop : safeTop);
    if (btnBottom > 0 && !hasCap) {
      /* 老版：内容可从系统钮顶对齐；次行在导航下 */
      padTop = Math.max(safeTop, Number((mb.back && mb.back.top) || (mb.share && mb.share.top) || safeTop));
    }
    root.style.setProperty('--xhs-nav-pad-top', padTop + 'px');
    root.style.setProperty('--xhs-nav-h', '44px');

    var btnTop = null;
    var btnBottom = 0;
    var rects2 = [];
    if (hasCap) rects2.push(cap);
    else {
      ['back', 'me', 'share'].forEach(function (k) {
        var r = mb[k];
        if (r && Number(r.width) > 0) rects2.push(r);
      });
    }
    rects2.forEach(function (r) {
      var t = Number(r.top);
      var b = Number(r.bottom);
      var h = Number(r.height);
      if (!isFinite(b) && isFinite(t) && isFinite(h)) b = t + h;
      if (isFinite(t) && t >= 0) btnTop = btnTop == null ? t : Math.min(btnTop, t);
      if (isFinite(b)) btnBottom = Math.max(btnBottom, b);
    });
    var capH = 32;
    if (btnTop != null && btnBottom > btnTop) capH = Math.max(28, Math.round(btnBottom - btnTop));
    var navBtnTop = btnTop != null ? btnTop : safeTop;
    // 新壳：导航行 = 胶囊高（与系统钮垂直对齐）；老壳：导航行 + 次行
    var chromeBody = shell === 'old' ? 94 : capH;
    // 内容顶 = chrome 底；chrome 自身用 --xhs-nav-btn-top 对齐系统钮顶
    var contentTop = navBtnTop + chromeBody;
    root.style.setProperty('--xhs-nav-btn-top', navBtnTop + 'px');
    root.style.setProperty('--xhs-chrome-body', chromeBody + 'px');
    root.style.setProperty('--xhs-nav-pad-top', contentTop + 'px');
    root.style.setProperty('--xhs-capsule-h', capH + 'px');
    if (hasCap) {
      var vw = document.documentElement.clientWidth || window.innerWidth || 0;
      var right = Math.max(0, vw - Number(cap.left));
      root.style.setProperty('--xhs-capsule-right', Math.ceil(right + 6) + 'px');
      root.style.setProperty('--xhs-capsule-left', Number(cap.left) + 'px');
      root.style.setProperty('--xhs-capsule-top', Number(cap.top) + 'px');
      root.style.setProperty('--xhs-capsule-w', Math.max(60, Math.round(Number(cap.width) || 87)) + 'px');
    } else {
      root.style.setProperty('--xhs-capsule-right', '96px');
      root.style.removeProperty('--xhs-capsule-left');
      root.style.removeProperty('--xhs-capsule-top');
      root.style.setProperty('--xhs-capsule-w', '87px');
    }
    return shell;
  }

  function refreshSafeArea() {
    var m = tool();
    function readFallbackSafeTop() {
      var root = document.documentElement;
      var safeTop = 0;
      try {
        var cs = getComputedStyle(root).getPropertyValue('--xhs-safe-t') || '0';
        safeTop = parseFloat(cs) || 0;
      } catch (e) {}
      if (!safeTop) {
        try { safeTop = parseFloat(getComputedStyle(document.documentElement).paddingTop) || 0; } catch (e2) {}
      }
      // 模拟器常见：状态栏约 44~54
      if (!safeTop) safeTop = 47;
      return safeTop;
    }
    if (!m || typeof m.getWindowInfo !== 'function') {
      var root = document.documentElement;
      // 端内无 getWindowInfo（<9.49）一定是老版壳，需让出系统返回钮；仅纯浏览器预览用 new
      var fallbackShell = m ? 'old' : 'new';
      var chromeBody = fallbackShell === 'old' ? 94 : 44;
      var safeTop = readFallbackSafeTop();
      root.setAttribute('data-xhs-shell', fallbackShell);
      root.style.setProperty('--xhs-nav-btn-top', safeTop + 'px');
      root.style.setProperty('--xhs-chrome-body', chromeBody + 'px');
      root.style.setProperty('--xhs-nav-pad-top', (safeTop + chromeBody) + 'px');
      root.style.setProperty('--xhs-capsule-h', '32px');
      root.style.setProperty('--xhs-capsule-w', '87px');
      root.style.setProperty('--xhs-capsule-right', '96px');
      root.style.removeProperty('--xhs-capsule-left');
      root.style.removeProperty('--xhs-capsule-top');
      return Promise.resolve(fallbackShell);
    }
    return Promise.resolve(m.getWindowInfo()).then(applyWindowInfo).catch(function () {
      var root = document.documentElement;
      var safeTop = readFallbackSafeTop();
      root.setAttribute('data-xhs-shell', 'old');
      root.style.setProperty('--xhs-nav-btn-top', safeTop + 'px');
      root.style.setProperty('--xhs-capsule-w', '87px');
      root.style.setProperty('--xhs-capsule-right', '96px');
      root.style.removeProperty('--xhs-capsule-left');
      root.style.removeProperty('--xhs-capsule-top');
      root.style.setProperty('--xhs-chrome-body', '94px');
      root.style.setProperty('--xhs-nav-pad-top', (safeTop + 94) + 'px');
      return 'old';
    });
  }

  function ensureStyles() {
    var chromeLink = document.querySelector('link[href*="xhs-chrome.css"]');
    /* 自动挂材质包（与 chrome.css 同目录的 xhs-skins.css） */
    if (chromeLink && !document.querySelector('link[href*="xhs-skins.css"]')) {
      var skins = document.createElement('link');
      skins.rel = 'stylesheet';
      skins.href = String(chromeLink.getAttribute('href') || '').replace(/xhs-chrome\.css(\?.*)?$/, 'xhs-skins.css$1');
      if (skins.href && skins.href.indexOf('xhs-skins.css') !== -1) {
        chromeLink.parentNode.insertBefore(skins, chromeLink);
      }
    }
    if (!document.body.getAttribute('data-skin')) {
      document.body.setAttribute('data-skin', 'glass');
    }
  }

  /* 顶栏图标：立体 emoji 风 PNG；含赞赏 §3.5 */
  var CHROME_ICONS = {
    settings: '<img class="xhs-chrome-emoji-img" src="' + CHROME_ICON_BASE + 'settings.png" alt="" draggable="false" />',
    more: '<img class="xhs-chrome-emoji-img" src="' + CHROME_ICON_BASE + 'gamepad.png" alt="" draggable="false" />',
    share: '<img class="xhs-chrome-emoji-img" src="' + CHROME_ICON_BASE + 'share.png" alt="" draggable="false" />',
    reward: '<img class="xhs-chrome-emoji-img" src="' + CHROME_ICON_BASE + 'reward.png" alt="" draggable="false" />'
  };

  function syncFollowTip(wrap) {
    var tip = (wrap && $('#xhsFollowTip', wrap)) || $('#xhsFollowTip');
    if (!tip) return;
    /* 跟在设置 / 分享 / 赞赏后面，避免被顶栏 margin 推到右侧 */
    var actions = $('#xhsChromeActionsNew', wrap) || $('#xhsChromeActionsNew');
    if (actions && tip.parentNode !== actions) actions.appendChild(tip);
    tip.style.left = '';
    tip.style.right = '';
    tip.style.top = '';
    var shell = document.documentElement.getAttribute('data-xhs-shell') || 'old';
    /* 新壳常驻「关注」入口；点开引导不隐藏 */
    var show = shell === 'new' && tip.getAttribute('data-enabled') === '1';
    tip.hidden = !show;
    if (!show) return;
    paintFollowChip(tip, wrap && wrap._xhsOpts);
  }

  function shortAuthorName(name) {
    var s = String(name || '').replace(/^\s*MR\.?\s*/i, '').trim();
    return s || '作者';
  }

  function paintFollowChip(tip, opts) {
    if (!tip) return;
    var author = authorOf(opts);
    var nameText = shortAuthorName(author.name);
    tip.setAttribute('aria-label', nameText + '，更多好玩');
    var name = tip.querySelector('.xhs-follow-tip__name');
    if (name) name.textContent = nameText;
    var img = tip.querySelector('img.xhs-follow-tip__av');
    if (!img) return;
    img.src = author.avatar || DEFAULT_AUTHOR.avatar;
    img.onerror = function () {
      img.onerror = null;
      var fallback = document.createElement('span');
      fallback.className = 'xhs-follow-tip__av is-fallback';
      fallback.setAttribute('aria-hidden', 'true');
      fallback.textContent = nameText.slice(0, 1);
      if (img.parentNode) img.parentNode.replaceChild(fallback, img);
    };
  }

  function buildChrome(opts) {
    var wrap = document.createElement('div');
    wrap.className = 'xhs-chrome';
    wrap.id = 'xhsChrome';
    wrap._xhsOpts = opts;
    /* §4.7：顶栏一律不显示工具名；新壳设置/分享/赞赏+作者芯片，旧壳另有更多好玩 */
    var titleText = '';
    var followSoft = opts.followSoft !== false;
    wrap.innerHTML =
      '<div class="xhs-chrome-nav' + (titleText ? ' has-title' : '') + '" id="xhsChromeNav">' +
        '<h1 class="xhs-chrome-title' + (titleText ? '' : ' is-hidden') + '" id="xhsChromeTitle"></h1>' +
        '<div class="xhs-chrome-actions" id="xhsChromeActionsNew"></div>' +
        '<button type="button" class="xhs-follow-tip" id="xhsFollowTip" hidden' +
          ' data-enabled="' + (followSoft ? '1' : '0') + '"' +
          ' aria-label="关注作者">' +
          '<img class="xhs-follow-tip__av" alt="" draggable="false" />' +
          '<span class="xhs-follow-tip__name"></span>' +
        '</button>' +
      '</div>' +
      '<div class="xhs-chrome-actions-row" id="xhsChromeActionsOld"></div>';
    paintFollowChip($('#xhsFollowTip', wrap), opts);

    var titleEl = $('#xhsChromeTitle', wrap);
    titleEl.textContent = titleText;
    var showReward = opts.showReward !== false && typeof opts.onReward === 'function';

    function mkBtns(host, hideMore) {
      host.innerHTML = '';
      [
        { id: 'settings', label: '设置', fn: opts.onSettings },
        { id: 'more', label: '更多好玩', fn: function () { openMore(opts); } },
        { id: 'share', label: '分享', fn: opts.onShare },
        { id: 'reward', label: '赞赏', fn: opts.onReward, optional: true }
      ].forEach(function (b) {
        if (b.id === 'more' && hideMore) return;
        if (b.id === 'reward' && !showReward) return;
        if (typeof b.fn !== 'function' && b.id !== 'more') return;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'xhs-chrome-btn xhs-chrome-btn--icon';
        btn.dataset.chrome = b.id;
        btn.setAttribute('aria-label', b.label);
        btn.setAttribute('title', b.label);
        if (b.id === 'reward') btn.hidden = !!opts.rewardHidden;
        btn.innerHTML = CHROME_ICONS[b.id] || b.label;
        btn.addEventListener('click', function (e) {
          e.preventDefault();
          if (b.id === 'more') openMore(opts);
          else if (typeof b.fn === 'function') b.fn();
        });
        host.appendChild(btn);
      });
    }

    mkBtns($('#xhsChromeActionsNew', wrap), true);
    mkBtns($('#xhsChromeActionsOld', wrap), false);

    var tip = $('#xhsFollowTip', wrap);
    var actionsNew = $('#xhsChromeActionsNew', wrap);
    if (tip && actionsNew) actionsNew.appendChild(tip);
    if (tip) {
      tip.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        openShareThenMore(opts);
      });
    }
    return wrap;
  }

  function fitTitle() {
    var shell = document.documentElement.getAttribute('data-xhs-shell') || 'old';
    var title = $('#xhsChromeTitle');
    var nav = $('#xhsChromeNav');
    if (!title || !nav) return;
    var text = (title.textContent || '').trim();
    /* §4.7：空名或 > 4 字 → 整段藏名 */
    if (!text || text.length > 4) {
      title.textContent = '';
      title.classList.add('is-hidden');
      nav.classList.remove('has-title');
      return;
    }
    if (shell !== 'new') {
      title.classList.remove('is-hidden');
      nav.classList.add('has-title');
      return;
    }
    /* §4.7：装不下先砍名 → 整段不显示（禁止 …） */
    title.classList.remove('is-hidden');
    nav.classList.add('has-title');
    requestAnimationFrame(function () {
      var actions = $('#xhsChromeActionsNew');
      if (!actions) return;
      var capRight = 96;
      try {
        capRight = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--xhs-capsule-right')) || 96;
      } catch (e) {}
      var limitRight = window.innerWidth - capRight - 4;
      var actRight = actions.getBoundingClientRect().right;
      var titleRight = title.getBoundingClientRect().right;
      var overflow = actRight > limitRight + 1 || titleRight > actions.getBoundingClientRect().left - 2;
      if (!overflow) {
        var btns = actions.querySelectorAll('.xhs-chrome-btn');
        for (var i = 0; i < btns.length; i++) {
          var b = btns[i];
          if (b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 1) {
            overflow = true;
            break;
          }
        }
      }
      if (overflow) {
        title.classList.add('is-hidden');
        nav.classList.remove('has-title');
      }
    });
  }

  function currentToolId(opts) {
    if (opts && opts.currentId) return String(opts.currentId);
    try {
      return document.documentElement.getAttribute('data-xhs-id') || '';
    } catch (e) {
      return '';
    }
  }

  function gamesOf(opts) {
    var src = (opts.games && opts.games.length) ? opts.games : RANK_GAMES.slice();
    var list = src.slice();
    var cur = currentToolId(opts);
    if (cur) {
      list = list.filter(function (g) { return g.id !== cur; });
    }
    list.sort(function (a, b) {
      return (Number(b.plays) || 0) - (Number(a.plays) || 0);
    });
    return list;
  }

  function animateOpen(mask) {
    /* 先挂上再双 rAF，保证初始 translateY(108%) 被绘制后再开启动画 */
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        if (mask && mask.parentNode) mask.classList.add('is-open');
      });
    });
  }

  function closeMore() {
    closeWish();
    var mask = $('#xhsMoreMask');
    if (!mask) return;
    mask.classList.remove('is-open');
    setTimeout(function () {
      if (mask && !mask.classList.contains('is-open') && mask.parentNode) mask.parentNode.removeChild(mask);
    }, 320);
  }

  function moreSheetOpen() {
    var mask = $('#xhsMoreMask');
    return !!(mask && mask.classList.contains('is-open'));
  }

  function closeGuide() {
    var moreMask = $('#xhsMoreMask');
    if (moreMask) moreMask.classList.remove('is-under-cap-guide');
    var mask = $('#xhsGuideMask');
    if (!mask) return;
    mask.classList.remove('is-open');
    setTimeout(function () {
      if (mask && !mask.classList.contains('is-open') && mask.parentNode) mask.parentNode.removeChild(mask);
    }, 320);
  }

  function guideSteps(game, opts) {
    var shell = document.documentElement.getAttribute('data-xhs-shell') || 'old';
    var imgs = (opts && opts.guideImages) || DEFAULT_GUIDE_IMAGES;
    var pack = shell === 'old' ? (imgs.old || imgs.new || []) : (imgs.new || imgs.old || []);
    return [
      {
        title: '点击右上角「⋯」',
        desc: '',
        img: pack[0] || '',
        layout: 'capsule'
      },
      {
        title: '点作者头像进入主页',
        desc: '',
        img: pack[1] || '',
        layout: 'author'
      },
      {
        title: '主页切到「作品」',
        desc: '',
        img: pack[2] || '',
        layout: 'works'
      }
    ];
  }

  function followGuideSteps(opts) {
    /* 与「更多游戏」前两步同图；文案第二步改为「点击关注」 */
    var shell = document.documentElement.getAttribute('data-xhs-shell') || 'old';
    var imgs = (opts && opts.guideImages) || DEFAULT_GUIDE_IMAGES;
    var pack = shell === 'old' ? (imgs.old || imgs.new || []) : (imgs.new || imgs.old || []);
    return [
      {
        title: '点击右上角「⋯」',
        img: pack[0] || '',
        layout: 'capsule'
      },
      {
        title: '点击关注',
        img: pack[1] || '',
        layout: 'author'
      }
    ];
  }

  function openStepsGuide(cfg) {
    cfg = cfg || {};
    closeGuide();
    var mask = document.createElement('div');
    mask.id = 'xhsGuideMask';
    mask.className = 'xhs-more-mask xhs-guide-mask';
    var sheet = document.createElement('div');
    sheet.className = 'xhs-more-sheet xhs-guide-sheet';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    var steps = cfg.steps || [];
    var stepsHtml = steps.map(function (s, i) {
      var n = i + 1;
      var media = s.img
        ? '<div class="xhs-guide-media"><img class="xhs-guide-img" src="' + s.img + '" alt="" loading="lazy" /></div>'
        : '<div class="xhs-guide-media is-empty" aria-hidden="true"><span>' + n + '</span></div>';
      return (
        '<div class="xhs-guide-step" data-step="' + n + '" data-layout="' + (s.layout || '') + '">' +
          '<div class="xhs-guide-copy">' +
            '<div class="xhs-guide-title"><span class="xhs-guide-num">' + n + '</span><span class="xhs-guide-title-text"></span></div>' +
          '</div>' +
          media +
        '</div>'
      );
    }).join('');
    sheet.innerHTML =
      '<div class="xhs-more-head"><h3></h3>' +
      '<button type="button" class="xhs-dlg-close" data-close-guide="1" aria-label="关闭">×</button></div>' +
      '<div class="xhs-guide-steps">' + stepsHtml + '</div>' +
      '<div class="xhs-guide-foot">' +
        '<button type="button" class="xhs-chrome-btn xhs-guide-done" data-close-guide="1">知道了</button>' +
      '</div>';
    var headTitle = $('h3', sheet);
    if (headTitle) headTitle.textContent = cfg.title || '引导';
    var stepNodes = sheet.querySelectorAll('.xhs-guide-step');
    for (var i = 0; i < stepNodes.length; i++) {
      var t = $('.xhs-guide-title-text', stepNodes[i]);
      if (t) t.textContent = steps[i].title;
    }
    if (cfg.highlightCapsule) {
      var moreMask = $('#xhsMoreMask');
      if (moreMask) moreMask.classList.add('is-under-cap-guide');
      mask.classList.add('has-cap-guide');
      var capGuide = document.createElement('div');
      capGuide.className = 'xhs-cap-guide';
      capGuide.setAttribute('aria-hidden', 'true');
      capGuide.innerHTML =
        '<div class="xhs-cap-guide__ring"></div>' +
        '<div class="xhs-cap-guide__pulse"></div>' +
        '<div class="xhs-cap-guide__pulse xhs-cap-guide__pulse--2"></div>' +
        '<div class="xhs-cap-guide__pointer">' +
          '<svg class="xhs-cap-guide__arrow" viewBox="0 0 38 34" fill="none">' +
            '<defs><linearGradient id="xhsCapArrG" x1="4" y1="28" x2="34" y2="4" gradientUnits="userSpaceOnUse">' +
              '<stop offset="0%" stop-color="#ff7eb3"/><stop offset="35%" stop-color="#ffd26f"/><stop offset="70%" stop-color="#5eead4"/><stop offset="100%" stop-color="#c084fc"/>' +
            '</linearGradient></defs>' +
            '<g class="xhs-cap-guide__c1">' +
              '<path d="M6 27L19 15L32 27" stroke="rgba(12,14,20,0.78)" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>' +
              '<path d="M6 27L19 15L32 27" stroke="url(#xhsCapArrG)" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>' +
            '</g>' +
            '<g class="xhs-cap-guide__c2">' +
              '<path d="M6 17L19 5L32 17" stroke="rgba(12,14,20,0.78)" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>' +
              '<path d="M6 17L19 5L32 17" stroke="url(#xhsCapArrG)" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>' +
            '</g>' +
          '</svg>' +
        '</div>';
      mask.appendChild(capGuide);
    }
    mask.appendChild(sheet);
    bindIconFallback(sheet);
    mask.addEventListener('click', function (e) {
      if (e.target === mask || (e.target && e.target.getAttribute('data-close-guide'))) {
        closeGuide();
        if (typeof cfg.onClose === 'function') cfg.onClose();
      }
    });
    document.body.appendChild(mask);
    animateOpen(mask);
  }

  function openFollowGuide(opts) {
    /* 「关注」是常驻入口，可反复打开引导；不因关 Sheet 而隐藏 */
    openStepsGuide({
      title: '关注作者',
      steps: followGuideSteps(opts),
      highlightCapsule: true
    });
  }

  function openGuide(game, opts) {
    /* 叠在「更多好玩」列表上，不关掉列表 Sheet */
    openStepsGuide({
      title: '更多游戏',
      steps: guideSteps(game, opts),
      highlightCapsule: true
    });
  }

  function authorOf(opts) {
    var src = (opts && opts.author) || DEFAULT_AUTHOR;
    return {
      name: src.name || DEFAULT_AUTHOR.name,
      bio: src.bio || DEFAULT_AUTHOR.bio,
      avatar: src.avatar || DEFAULT_AUTHOR.avatar
    };
  }

  function renderAuthorBar(opts) {
    var author = authorOf(opts);
    var row = document.createElement('div');
    row.className = 'xhs-more-author';
    var main = document.createElement('button');
    main.type = 'button';
    main.className = 'xhs-more-author-main';
    main.setAttribute('aria-label', (author.name || '作者') + '，查看如何去主页');
    var img = document.createElement('img');
    img.className = 'xhs-more-author-av';
    img.alt = '';
    img.src = author.avatar;
    img.addEventListener('error', function () {
      var fallback = document.createElement('span');
      fallback.className = 'xhs-more-author-av is-fallback';
      fallback.setAttribute('aria-hidden', 'true');
      fallback.textContent = (author.name || '作').slice(0, 1);
      if (img.parentNode) img.parentNode.replaceChild(fallback, img);
    });
    var copy = document.createElement('span');
    copy.className = 'xhs-more-author-copy';
    var name = document.createElement('span');
    name.className = 'xhs-more-author-name';
    name.textContent = author.name || '';
    var bio = document.createElement('span');
    bio.className = 'xhs-more-author-bio';
    bio.textContent = String(author.bio || '').split('\n')[0];
    copy.appendChild(name);
    copy.appendChild(bio);
    main.appendChild(img);
    main.appendChild(copy);
    main.addEventListener('click', function () {
      openGuide(null, opts);
    });
    var follow = document.createElement('button');
    follow.type = 'button';
    follow.className = 'xhs-more-follow';
    follow.textContent = '去关注';
    follow.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      openFollowGuide(opts);
    });
    row.appendChild(main);
    row.appendChild(follow);
    return row;
  }

  function renderGameIcon(g) {
    if (g.icon) {
      return '<img class="xhs-more-ico" src="' + g.icon + '" alt="" loading="lazy" />';
    }
    var emoji = g.emoji || '✦';
    return '<span class="xhs-more-ico placeholder" aria-hidden="true">' + emoji + '</span>';
  }

  function bindIconFallback(root) {
    var imgs = (root || document).querySelectorAll('img.xhs-more-ico');
    for (var i = 0; i < imgs.length; i++) {
      imgs[i].addEventListener('error', function () {
        var span = document.createElement('span');
        span.className = 'xhs-more-ico placeholder';
        span.setAttribute('aria-hidden', 'true');
        span.textContent = '✦';
        if (this.parentNode) this.parentNode.replaceChild(span, this);
      });
    }
  }

  function tryNavigateOrGuide(g, btn, opts) {
    var mt = tool();
    var appId = g && g.appId;
    var cur = currentToolId(opts);
    if (cur && g && g.id === cur) return;
    if (!appId || !mt || typeof mt.navigateToMiniTool !== 'function') {
      openGuide(g, opts);
      return;
    }
    if (btn) btn.disabled = true;
    var done = false;
    function fallback() {
      if (done) return;
      done = true;
      if (btn) btn.disabled = false;
      openGuide(g, opts);
    }
    try {
      var ret = mt.navigateToMiniTool({
        appId: appId,
        extraData: { from: (opts && opts.currentId) || '' }
      });
      if (ret && typeof ret.then === 'function') {
        ret.then(function () {
          done = true;
          if (btn) btn.disabled = false;
        }, fallback);
      } else {
        done = true;
        if (btn) btn.disabled = false;
      }
    } catch (e) {
      fallback();
    }
  }

  var moreIgnoreCloseUntil = 0;

  function openShareThenMore(opts) {
    var mt = tool();
    if (mt && typeof mt.share === 'function') {
      try {
        var ret = mt.share({ type: 'card' });
        if (ret && typeof ret.then === 'function') ret.then(function () {}, function () {});
      } catch (e) {}
    }
    /* 关掉分享面板的点击可能落到蒙层上，短时间内不要把刚打开的列表关掉 */
    moreIgnoreCloseUntil = Date.now() + 700;
    openMore(opts);
  }

  function wishOn() {
    var G = global.XhsEngageGate;
    if (G && typeof G.isFeatureEnabled === 'function') {
      if (G.GLOBAL_FEATURES && typeof G.GLOBAL_FEATURES.wishComment === 'undefined') {
        var at = Number(G.REVIEW_OPEN_AT) || 0;
        return !(at > 0) || Date.now() >= at;
      }
      return G.isFeatureEnabled('wishComment');
    }
    return true;
  }

  function wishToolMeta(opts) {
    opts = opts || chromeOpts || {};
    var id = currentToolId(opts);
    var name = '';
    var cat = '';
    try {
      name = document.documentElement.getAttribute('data-xhs-title') || '';
    } catch (e) {}
    var i;
    for (i = 0; i < RANK_GAMES.length; i++) {
      if (RANK_GAMES[i].id === id) {
        if (!name) name = RANK_GAMES[i].name || '';
        cat = RANK_GAMES[i].cat || '';
        break;
      }
    }
    if (!name) name = '这个小工具';
    return { id: id, name: name, cat: cat };
  }

  function wishDraft(meta, topic) {
    return '想看「' + meta.name + '」再加' + topic;
  }

  function wishOptions(kind, opts) {
    var custom = global.XhsWishOptions;
    if (custom && custom.length) {
      return custom.map(function (it) {
        return {
          chip: String(it.chip || it.label || ''),
          draft: String(it.draft || wishDraft(wishToolMeta(opts), it.topic || it.chip || '新内容'))
        };
      }).filter(function (it) { return it.chip; });
    }
    var meta = wishToolMeta(opts);
    var pool = [];
    var seen = {};
    function pushAll(list) {
      var i;
      for (i = 0; i < (list || []).length; i++) {
        var it = list[i];
        if (!it || !it.chip || seen[it.chip]) continue;
        seen[it.chip] = 1;
        pool.push({ chip: it.chip, draft: wishDraft(meta, it.topic || it.chip) });
      }
    }
    if (kind && kind !== 'more' && WISH_BY_KIND[kind]) pushAll(WISH_BY_KIND[kind]);
    pushAll(WISH_SHARED);
    pushAll(WISH_BY_CAT[meta.cat] || WISH_BY_CAT['解压']);
    return pool.slice(0, 6);
  }

  function wishToast(msg) {
    try {
      if (global.XhsAppBind && typeof global.XhsAppBind.toast === 'function') {
        global.XhsAppBind.toast(msg);
        return;
      }
    } catch (e) {}
    var el = document.getElementById('xhsWishToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'xhsWishToast';
      el.className = 'xhs-wish-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(wishToast._t);
    wishToast._t = setTimeout(function () {
      el.classList.remove('is-show');
    }, 1800);
  }

  function closeWish(immediate) {
    var mask = document.getElementById(WISH_MASK_ID);
    if (!mask) return;
    if (immediate) {
      if (mask.parentNode) mask.parentNode.removeChild(mask);
      return;
    }
    mask.classList.remove('is-open');
    mask.classList.add('is-closing');
    setTimeout(function () {
      if (mask && mask.parentNode && !mask.classList.contains('is-open')) {
        mask.parentNode.removeChild(mask);
      }
    }, 220);
  }

  function openWishComment(content) {
    var G = global.XhsEngageGate;
    if (G && typeof G.openComment === 'function') {
      return Promise.resolve(G.openComment(content));
    }
    var mt = global.xhs && global.xhs.miniTool;
    if (!mt || typeof mt.interactionOpenApi !== 'function') {
      return Promise.resolve({ ok: true, simulated: true });
    }
    return Promise.resolve(
      mt.interactionOpenApi({
        payload: { action: 'post_comment', content: content || '' },
        saveToAlbum: false
      })
    ).then(function () {
      return { ok: true };
    }).catch(function (err) {
      return { ok: false, errMsg: (err && err.errMsg) || '拉起评论失败' };
    });
  }

  function openWish(opts) {
    opts = opts || {};
    if (!wishOn()) return;
    closeWish(true);
    var kind = opts.kind || 'more';
    var options = wishOptions(kind, opts);
    if (!options.length) return;
    var selected = 0;
    var mask = document.createElement('div');
    mask.id = WISH_MASK_ID;
    mask.className = 'xhs-wish-mask';
    var card = document.createElement('div');
    card.className = 'xhs-wish-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.innerHTML =
      '<div class="xhs-wish-head">' +
        '<strong>许愿</strong>' +
        '<button type="button" class="xhs-dlg-close" data-wish-close="1" aria-label="关闭">×</button>' +
      '</div>' +
      '<p class="xhs-wish-hint"></p>' +
      '<div class="xhs-wish-chips" id="xhsWishChips"></div>' +
      '<div class="xhs-wish-draft">' +
        '<span class="xhs-wish-draft-lab">将带到评论区</span>' +
        '<p class="xhs-wish-draft-text" id="xhsWishDraft"></p>' +
      '</div>' +
      '<button type="button" class="xhs-wish-go" id="xhsWishGo">去评论区说说</button>' +
      '<button type="button" class="xhs-wish-later" data-wish-close="1">先玩着</button>';
    mask.appendChild(card);
    $('.xhs-wish-hint', card).textContent = WISH_KIND_HINT[kind] || WISH_KIND_HINT.more;
    var chipsHost = $('#xhsWishChips', card);
    var draftEl = $('#xhsWishDraft', card);
    function paint() {
      var nodes = chipsHost.querySelectorAll('.xhs-wish-chip');
      var i;
      for (i = 0; i < nodes.length; i++) {
        nodes[i].classList.toggle('is-on', i === selected);
      }
      if (draftEl) draftEl.textContent = '「' + options[selected].draft + '」';
    }
    options.forEach(function (it, idx) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'xhs-wish-chip';
      btn.textContent = it.chip;
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        selected = idx;
        paint();
      });
      chipsHost.appendChild(btn);
    });
    paint();
    mask.addEventListener('click', function (e) {
      if (e.target === mask || (e.target && e.target.getAttribute('data-wish-close'))) {
        closeWish();
      }
    });
    var go = $('#xhsWishGo', card);
    if (go) {
      go.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        var text = options[selected] && options[selected].draft;
        Promise.resolve(openWishComment(text)).then(function (res) {
          res = res || { ok: true };
          if (!res.ok && !res.simulated) {
            wishToast(res.errMsg || '拉起评论失败');
            return;
          }
          if (res.simulated) wishToast('当前环境不能发评论');
          closeWish();
        });
      });
    }
    document.body.appendChild(mask);
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        if (mask.parentNode) mask.classList.add('is-open');
      });
    });
  }

  function wishListKind(el) {
    var i;
    for (i = 0; i < WISH_LISTS.length; i++) {
      try {
        if (el.matches && el.matches(WISH_LISTS[i].sel)) return WISH_LISTS[i].kind;
      } catch (e) {}
    }
    return '';
  }

  function ensureWishItem(list) {
    if (!list || !wishOn()) return;
    var kind = wishListKind(list);
    if (!kind) return;
    var kids = list.children;
    var hasReal = false;
    var i;
    for (i = 0; i < kids.length; i++) {
      if (!kids[i].classList.contains('xhs-wish-item')) {
        hasReal = true;
        break;
      }
    }
    var exist = null;
    for (i = 0; i < kids.length; i++) {
      if (kids[i].classList.contains('xhs-wish-item')) {
        exist = kids[i];
        break;
      }
    }
    if (!hasReal) {
      if (exist && exist.parentNode) exist.parentNode.removeChild(exist);
      return;
    }
    if (exist) {
      if (exist !== list.lastElementChild) list.appendChild(exist);
      return;
    }
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'xhs-wish-item';
    btn.setAttribute('data-kind', kind);
    btn.textContent = WISH_KIND_LABEL[kind] || '许愿';
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      openWish({ kind: kind });
    });
    list.appendChild(btn);
  }

  function scanWishLists() {
    if (!wishOn()) {
      var olds = document.querySelectorAll('.xhs-wish-item');
      var i;
      for (i = 0; i < olds.length; i++) {
        if (olds[i].parentNode) olds[i].parentNode.removeChild(olds[i]);
      }
      return;
    }
    var seen = [];
    WISH_LISTS.forEach(function (rule) {
      var nodes = document.querySelectorAll(rule.sel);
      var j;
      for (j = 0; j < nodes.length; j++) {
        if (seen.indexOf(nodes[j]) >= 0) continue;
        seen.push(nodes[j]);
        ensureWishItem(nodes[j]);
      }
    });
  }

  function startWishWatch() {
    if (wishWatchStarted) {
      scanWishLists();
      return;
    }
    wishWatchStarted = true;
    scanWishLists();
    if (typeof MutationObserver === 'function' && document.body) {
      var obs = new MutationObserver(function () {
        scanWishLists();
      });
      obs.observe(document.body, { childList: true, subtree: true });
    }
  }

  function openMore(opts) {
    if (moreSheetOpen()) return;
    closeMore();
    closeGuide();
    closeWish();
    var list = gamesOf(opts);
    var mask = document.createElement('div');
    mask.id = 'xhsMoreMask';
    mask.className = 'xhs-more-mask';
    var sheet = document.createElement('div');
    sheet.className = 'xhs-more-sheet xhs-more-sheet--catalog';
    sheet.innerHTML =
      '<div class="xhs-more-head">' +
        '<h3>更多游戏</h3>' +
        '<span class="xhs-more-count" id="xhsMoreCount"></span>' +
        '<button type="button" class="xhs-dlg-close" data-close="1" aria-label="关闭">×</button>' +
      '</div>' +
      '<div class="xhs-more-author-slot" id="xhsMoreAuthor"></div>' +
      '<div class="xhs-more-cats" id="xhsMoreCats" role="tablist" aria-label="游戏分类"></div>' +
      '<div class="xhs-more-body">' +
        '<div class="xhs-more-grid" id="xhsMoreList"></div>' +
      '</div>' +
      (wishOn()
        ? '<div class="xhs-more-foot" id="xhsMoreFoot">' +
            '<div class="xhs-more-comment">' +
              '<span class="xhs-more-comment-copy">' +
                '<span class="xhs-more-comment-title">许愿新玩法</span>' +
                '<span class="xhs-more-comment-sub">想看的新游戏或新功能，写在评论里</span>' +
              '</span>' +
              '<button type="button" class="xhs-more-comment-btn" id="xhsMoreComment">去许愿</button>' +
            '</div>' +
          '</div>'
        : '');
    mask.appendChild(sheet);
    var wishBtn = $('#xhsMoreComment', sheet);
    if (wishBtn) {
      wishBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        openWish({ kind: 'more' });
      });
    }
    var authorHost = $('#xhsMoreAuthor', sheet);
    if (authorHost) authorHost.appendChild(renderAuthorBar(opts));
    var countEl = $('#xhsMoreCount', sheet);
    if (countEl) countEl.textContent = list.length + ' 款';
    var host = $('#xhsMoreList', sheet);
    var catsHost = $('#xhsMoreCats', sheet);
    var activeCat = '全部';

    function paintGrid() {
      host.innerHTML = '';
      var shown = activeCat === '全部' ? list : list.filter(function (g) {
        return (g.cat || g.tag || '') === activeCat;
      });
      shown.forEach(function (g) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'xhs-more-item';
        btn.innerHTML =
          renderGameIcon(g) +
          '<span class="xhs-more-name"></span>' +
          '<span class="xhs-more-blurb"></span>';
        $('.xhs-more-name', btn).textContent = g.name;
        $('.xhs-more-blurb', btn).textContent = g.short || g.blurb || '';
        btn.addEventListener('click', function () {
          tryNavigateOrGuide(g, btn, opts);
        });
        host.appendChild(btn);
      });
      bindIconFallback(host);
    }

    MORE_CATS.forEach(function (cat) {
      var chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'xhs-more-cat' + (cat === activeCat ? ' is-on' : '');
      chip.setAttribute('role', 'tab');
      chip.setAttribute('aria-selected', cat === activeCat ? 'true' : 'false');
      chip.textContent = cat;
      chip.addEventListener('click', function () {
        activeCat = cat;
        var chips = catsHost.querySelectorAll('.xhs-more-cat');
        for (var i = 0; i < chips.length; i++) {
          var on = chips[i].textContent === activeCat;
          chips[i].classList.toggle('is-on', on);
          chips[i].setAttribute('aria-selected', on ? 'true' : 'false');
        }
        paintGrid();
      });
      catsHost.appendChild(chip);
    });
    paintGrid();
    mask.addEventListener('click', function (e) {
      if (e.target === mask || (e.target && e.target.getAttribute('data-close'))) {
        if (Date.now() < moreIgnoreCloseUntil) return;
        closeGuide();
        closeMore();
      }
    });
    document.body.appendChild(mask);
    animateOpen(mask);
  }

  function setShareLabel(text) {
    var label = text == null || text === '' ? '分享' : String(text);
    var nodes = document.querySelectorAll('#xhsChrome [data-chrome="share"]');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].setAttribute('aria-label', label);
      nodes[i].setAttribute('title', label);
      // 图标钮只改无障碍文案，不覆盖 SVG
      if (!nodes[i].classList.contains('xhs-chrome-btn--icon')) {
        nodes[i].textContent = label;
      }
    }
    fitTitle();
  }

  function setRewardVisible(on) {
    var nodes = document.querySelectorAll('#xhsChrome [data-chrome="reward"]');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].hidden = !on;
    }
  }

  function mount(opts) {
    opts = opts || {};
    chromeOpts = opts;
    ensureStyles();
    try { document.body.classList.add('has-xhs-chrome'); } catch (e) {}
    var old = $('#xhsChrome');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var el = buildChrome(opts);
    var host = opts.host ? (typeof opts.host === 'string' ? $(opts.host) : opts.host) : document.body;
    if (!host) host = document.body;
    host.appendChild(el);
    function afterSafe() {
      fitTitle();
      syncFollowTip(el);
    }
    refreshSafeArea().then(afterSafe);
    window.addEventListener('resize', function () {
      refreshSafeArea().then(afterSafe);
    });
    if (global.XhsEngageGate && typeof global.XhsEngageGate.startAutoShare === 'function') {
      global.XhsEngageGate.startAutoShare({
        enabled: opts.autoShare !== false,
        toolId: opts.currentId || ''
      });
    }
    startWishWatch();
    return {
      el: el,
      refresh: function () { return refreshSafeArea().then(afterSafe); },
      openMore: function () { openMore(opts); },
      openWish: function (wishOpts) { openWish(wishOpts || { kind: 'more' }); },
      setShareLabel: setShareLabel,
      setRewardVisible: setRewardVisible
    };
  }

  global.XhsChrome = {
    mount: mount,
    refreshSafeArea: refreshSafeArea,
    setShareLabel: setShareLabel,
    setRewardVisible: setRewardVisible,
    openWish: openWish,
    RANK_GAMES: RANK_GAMES
  };
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);
