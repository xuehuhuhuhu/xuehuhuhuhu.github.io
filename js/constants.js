// 全局常量与静态配置
export const APP_NAME = '药丸星球';
export const APP_VERSION = '1.1.0';
// 免费静态版（GitHub Pages 等）：构建脚本会先加载 /js/static-config.js，把 window.__YAOWAN_STATIC__ 设为 true
export const STATIC_BUILD = typeof window !== 'undefined' && !!window.__YAOWAN_STATIC__;

export const THEMES = [
  { id: 'songmo', name: '松墨朱砂', desc: '宣纸松烟 × 朱砂红，新中式书桌', dark: false, colors: ['#f4ecdc', '#221a2b', '#e4573d', '#2f8f83', '#f2c14e'] },
  { id: 'midnight', name: '午夜电光', desc: '深邃夜空 × 电光青与霓虹粉', dark: true, colors: ['#0d1022', '#f4f1e8', '#64f4ff', '#ff4fa3', '#d6ff4b'] },
  { id: 'klein', name: '克莱因假日', desc: '克莱因蓝撞暖橙，美术馆海报感', dark: false, colors: ['#efe9dc', '#1f2fc4', '#ff6a2b', '#ffdf4d', '#111233'] },
  { id: 'berry', name: '莓果芥末', desc: '暗莓紫 × 芥末黄 × 莓粉', dark: true, colors: ['#1b111c', '#fff3e4', '#ffd23f', '#ff6b9a', '#b18cff'] },
  { id: 'lab', name: '酸性实验室', desc: '黑底荧光酸绿 × 品红 × 冰蓝', dark: true, colors: ['#0b0c0b', '#f2f5ee', '#c8ff3d', '#ff3ec8', '#3de8ff'] },
  { id: 'terracotta', name: '陶土孔雀', desc: '陶土橘 × 孔雀蓝绿 × 暖沙', dark: false, colors: ['#f2e1ce', '#2c1e19', '#c65a2e', '#1c8c86', '#e9b44c'] },
  { id: 'sakura', name: '樱与藏青', desc: '樱粉 × 藏青，温柔又利落', dark: false, colors: ['#fbe7ed', '#1c2048', '#e24f7a', '#24306f', '#ffc0d0'] },
  { id: 'citrus', name: '柠檬葡萄', desc: '柠檬黄 × 葡萄紫 × 青柠绿', dark: false, colors: ['#f7f0cd', '#261c40', '#6b3fd4', '#a9cc22', '#ffb02e'] },
];
export const DEFAULT_THEME = 'songmo';

export const FONTS = [
  { id: 'sans', name: '思源黑体', sample: '药丸星球 349', desc: '清晰耐读 · 长文与刷题首选' },
  { id: 'serif', name: '思源宋体', sample: '药丸星球 349', desc: '书卷气 · 适合沉浸阅读' },
  { id: 'kuai', name: '站酷快乐体', sample: '药丸星球 349', desc: '手绘可爱风 · 元气满满' },
  { id: 'qi', name: '瘦金体', sample: '药丸星球 349', desc: '凌东齐伋复刻 · 清瘦锋利' },
];
export const DEFAULT_FONT = 'sans';

export const SUBJECT_ORDER = ['药理', '药剂', '药分', '药化', '药管', '英语'];
export const SUBJECT_COLORS = { 药理: '#e4573d', 药剂: '#2f8f83', 药分: '#3b6fd8', 药化: '#9b51c7', 药管: '#c98a12', 英语: '#d6457e' };
export const SUBJECT_EMOJI = { 药理: '💊', 药剂: '🧪', 药分: '🔬', 药化: '🧬', 药管: '📜', 英语: '📖' };
export const SUBJECT_FALLBACK = {
  药理: { name: '药理学', short: '药理', desc: '总论、传出神经、中枢、心血管、内分泌与抗菌药', types: ['single', 'judge'] },
  药剂: { name: '药剂学', short: '药剂', desc: '剂型设计、制备工艺、质量控制与生物药剂学', types: ['single', 'multi', 'judge'] },
  药分: { name: '药物分析', short: '药分', desc: '药典标准、鉴别、检查、含量测定与方法学验证', types: ['fill', 'short'] },
  药化: { name: '药物化学', short: '药化', desc: '药物设计、构效关系、合成与作用机制', types: ['fill', 'short'] },
  药管: { name: '药事管理学', short: '药管', desc: '药品全生命周期监管、法规与药师制度', types: ['short'] },
  英语: { name: '英语', short: '英语', desc: '六级核心词 · 120 篇故事语境 · 词义速记', types: ['single'] },
};
export const TYPE_NAMES = { single: '单项选择题', multi: '多项选择题', judge: '判断题', fill: '填空题', short: '简答题', term: '名词解释' };
export const TYPE_SHORT = { single: '单选', multi: '多选', judge: '判断', fill: '填空', short: '简答', term: '名解' };
export const RULE_CARDS = [
  { subject: '药理', types: '单选 + 判断', note: '单选主力；判断 75 题' },
  { subject: '药剂', types: '单选 + 多选 + 判断', note: '全部多选都在这；判断 100 题，多于药理' },
  { subject: '药分', types: '填空 + 简答', note: '药典、鉴别、检查与含量测定' },
  { subject: '药化', types: '填空 + 简答', note: '结构、构效关系与合成' },
  { subject: '药管', types: '简答', note: '法规与药事管理核心要点' },
  { subject: '英语', types: '六级词义单选', note: '572 个六级核心词 · 120 篇故事' },
];

export const PRACTICE_MODES = [
  { id: 'all', name: '全部题目', desc: '按题库顺序过一遍' },
  { id: 'random', name: '随机 20 题', desc: '打乱顺序，快速自测' },
  { id: 'unseen', name: '只做未做', desc: '过滤掉已经提交过的题' },
  { id: 'wrong', name: '错题重练', desc: '只练错题本里的题' },
];

export const COMMUNITY_CATEGORIES = ['经验分享', '题目讨论', '找搭子', '资料互助', '日常打卡'];
export const DAILY_POLICY_TEXT = '每天推送 5 条精选学习内容，固定包含药学与 AI 两个方向';
export const DAILY_POLICY_SHORT = '每天 5 条 · 药学 + AI';

export const DAILY_PROMPT_IDEAS = ['戴侦探帽和圆框眼镜', '系红色围巾，背小书包', '戴皇冠和披风，像个小国王', '戴耳机，穿卫衣', '戴草帽，围蓝色围巾', '穿宇航服，戴透明头盔'];
export const MAX_OUTFITS = 12;
export const MAX_TERM_MASTERY = 0.8;

export const PET_FEED_EXP = 7;
export const EXP_BASE = 30;
export const EXP_PER_LEVEL = 18;
export function expForLevel(level) { return EXP_BASE + Math.max(0, level - 1) * EXP_PER_LEVEL; }
export function levelTitle(level) {
  if (level >= 10) return '传说伙伴';
  if (level >= 7) return '学霸搭子';
  if (level >= 4) return '自习室常驻';
  if (level >= 2) return '初级陪读';
  return '刚破壳';
}
export const STREAK_MILESTONES = [3, 7, 14, 21, 30, 60, 100];
