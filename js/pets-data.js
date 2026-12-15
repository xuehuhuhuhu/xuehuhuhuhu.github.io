// 像素宠物数据与渲染器（由 scripts/export_pets.py 生成，请勿手改）
// 5 只 20×20 像素小宠：火龙/老虎/兔子/鹦鹉/乌龟
export const PET_ORDER = ["dragon", "tiger", "rabbit", "parrot", "turtle"];
export const PET_META = {"dragon": {"name": "火龙", "defaultName": "阿焰", "species": "喷火小恐龙", "personality": "热情、嘴硬心软，最喜欢在深夜陪你刷药理。", "greet": ["今天也要把药理拿下哦！", "呼——给你喷一口好运火！", "喂我一口星粮，我就帮你记牢一个知识点！"], "color": "#ff7f45"}, "tiger": {"name": "老虎", "defaultName": "小斑", "species": "元气小虎", "personality": "自带加油喇叭，负责盯着你的学习进度不放水。", "greet": ["吼！今天刷题了吗？", "别摸鱼啦，我盯着你呢。", "药剂多选题，一题都不能放过！"], "color": "#f59a3c"}, "rabbit": {"name": "兔子", "defaultName": "团团", "species": "软萌兔兔", "personality": "温柔学霸兔，擅长在你焦虑时塞给你一颗定心丸。", "greet": ["慢慢来，比较快。", "错题不可怕，弄懂就是赚到。", "今天也辛苦啦，摸摸头。"], "color": "#ffa6c1"}, "parrot": {"name": "鹦鹉", "defaultName": "啾啾", "species": "话痨鹦鹉", "personality": "六级单词复读机，随时随地带你念单词。", "greet": ["abandon！啊不是，今天背新词！", "跟我念：persistent，坚持不懈！", "英语故事读了没？"], "color": "#49c96d"}, "turtle": {"name": "乌龟", "defaultName": "慢慢", "species": "沉稳小龟", "personality": "养生派，慢悠悠但从不缺席每一天的打卡。", "greet": ["不着急，一天一小步。", "坚持打卡，就是最快的捷径。", "要不要一起做套每日速递？"], "color": "#6cc286"}};
export const PET_SPRITES = {"dragon": {"palette": {"k": "#241a2d", "o": "#ff7f45", "d": "#d4512b", "l": "#ffe0a3", "a": "#b83a5e", "b": "#ffe45c", "w": "#fffaf2", "c": "#fff0c4"}, "grid": ["....................", ".....kk......kk.....", "....kcck.kkkkcck....", "....kcckkoookcck....", "....kccoooooocck....", "....kdoooooooodk....", "..kkkowkooookwookk..", ".kaaaowkooookwooaak.", "kaaaaoooolllllooaaak", "kaaaaaooolkllkoabbbk", "kaaaaakoollkklaaabbk", "kaaaaakkoollddaoooak", "kaaaaakoooooooaooook", ".kaaakooodoooooaaook", "..kkkkooodoooookoook", ".....kooooodooooook.", ".....kddoododdoook..", ".....kddooooddkkk...", "......kkkkkkkk......", "...................."]}, "tiger": {"palette": {"k": "#2c1c16", "o": "#f59a3c", "d": "#c7791e", "l": "#fff6e3", "w": "#fffaf0", "p": "#ff8fa3"}, "grid": [".....kkk....kkk.....", "....koook..koook....", "....koook..koook....", "....kopokkkoopok....", "....kokookkookok....", ".....koooooooook....", "....koowkookwook....", "....koowkookwoook...", ".....kooolllookok...", ".....koolppllook....", "......kdlkkldok..k..", ".......kokklok..kwk.", "......kkooookok.kook", ".....kokoolokookkook", ".....kooollloookoook", ".....koollklloooook.", "......kooklloooook..", ".....klloolollkkk...", ".....kllkkkkllk.....", "......kk....kk......"]}, "rabbit": {"palette": {"k": "#2b1f33", "w": "#fffaf4", "g": "#e6def2", "p": "#ffa6c1"}, "grid": ["......kkk..kkk......", ".....kwwwkkwwwk.....", ".....kwpwkkwpwk.....", ".....kwpwkkwpwk.....", ".....kwpwkkwpwk.....", ".....kwpwkkwpwk.....", ".....kwpwkkwpwk.....", ".....kwwwkkwwwk.....", "......kwwwwwwwk.....", ".....kwwwwwwwwwk....", ".....kwwkwwwwkwk....", ".....kwkkgggkkwk....", ".....kpwgwpwgpwk....", ".....kwwgkkkgwwk....", "......kwwwpwwwk.....", "......kwwwwwwwk.....", ".....kwwwwwwwwwk....", ".....kwwwwwwwwwk....", ".....kwwwwwwwwwk....", ".....kwwwwwwwwk....."]}, "parrot": {"palette": {"k": "#1e2430", "o": "#49c96d", "l": "#d4f7a8", "t": "#2b9c9a", "d": "#1f7a78", "a": "#ffa62b", "r": "#f25f5c", "b": "#3d6ee8", "w": "#fffaf2"}, "grid": [".........krrrk......", "........krrrrrk.....", ".........krrrk......", "........koooook.....", ".......koooooookk...", ".......koooowkokak..", ".......koooowkoaaak.", ".......kooooooodaak.", "......kooooooooaadk.", ".....kottoooookkdk..", "....kotdttooook.k...", "....kottdtooook.....", "....kotdttooook.....", "....kottttooook.....", "....kottdtooook.....", ".....kttttoook......", "......kttooorbk.....", ".......koookrrbk....", ".......kaakaarrbk...", ".......kaakaakkk...."]}, "turtle": {"palette": {"k": "#20241c", "g": "#6cc286", "s": "#8e6b46", "h": "#d9aa62", "y": "#f5dd9a", "w": "#fffaf2", "p": "#ff9aa9"}, "grid": ["....................", "....................", "....................", "....................", "....................", ".........kkkk.......", ".......kksssskk.....", "......ksssshsssk....", "...kkkshhhhhhsssk...", "..kggsshhhshsshssk..", ".kgwwsshhhssshhhsk..", ".kgkkssshhshhhhssk..", ".kpggsshhhhhhhsssk..", "..kkkpsshhshhhssskk.", ".....kssyyyyyysskkgk", ".....kyyyyyyyyyykggk", "....kggkyyyyyyggkkk.", "....kggkkkkkkkggk...", "....kggk.....kggk...", ".....kk.......kk...."]}};

export const ACCESSORIES = [
  { id: 'none', name: '不戴配饰', emoji: '⬜' },
  { id: 'crown', name: '小皇冠', emoji: '👑' },
  { id: 'glasses', name: '酷墨镜', emoji: '🕶️' },
  { id: 'scarf', name: '红围巾', emoji: '🧣' },
  { id: 'bow', name: '蝴蝶结', emoji: '🎀' },
  { id: 'flower', name: '小花花', emoji: '🌸' },
];

export function renderPetSVG(type, opts = {}) {
  const sprite = PET_SPRITES[type] || PET_SPRITES.dragon;
  const { palette, grid } = sprite;
  const size = 20, px = opts.scale || 10;
  let rects = '';
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const ch = grid[y][x];
      if (ch === '.' || !palette[ch]) continue;
      rects += '<rect x="' + x + '" y="' + y + '" width="1.01" height="1.01" fill="' + palette[ch] + '"/>';
    }
  }
  const extra = accessorySVG(opts.accessory, palette);
  const W = size * px;
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" width="' + W + '" height="' + W + '" shape-rendering="crispEdges" role="img" aria-label="像素' + (PET_META[type]?.name || '宠物') + '">' + rects + extra + '</svg>';
}

function accessorySVG(id, palette) {
  const ink = palette.k || '#241a2d';
  if (id === 'crown') {
    return '<g><path d="M6.5 1.2 L6.5 3.2 L5 2.2 L5.8 0 L8 1.6 L10 0 L12 1.6 L14.2 0 L15 2.2 L13.5 3.2 L13.5 1.2 Z" fill="#ffd84d" stroke="' + ink + '" stroke-width="0.35"/><circle cx="10" cy="0.9" r="0.45" fill="#ff6b6b"/></g>';
  }
  if (id === 'glasses') {
    return '<g><rect x="5.6" y="6.3" width="4" height="2.4" rx="0.7" fill="#1b1b2f" stroke="' + ink + '" stroke-width="0.3"/><rect x="10.4" y="6.3" width="4" height="2.4" rx="0.7" fill="#1b1b2f" stroke="' + ink + '" stroke-width="0.3"/><rect x="9.6" y="7" width="0.9" height="0.5" fill="' + ink + '"/><rect x="6.4" y="6.9" width="1.1" height="0.5" fill="#8fd3ff" opacity="0.8"/><rect x="11.2" y="6.9" width="1.1" height="0.5" fill="#8fd3ff" opacity="0.8"/></g>';
  }
  if (id === 'scarf') {
    return '<g><rect x="5.5" y="15" width="9" height="1.5" rx="0.4" fill="#e94f4f" stroke="' + ink + '" stroke-width="0.3"/><rect x="12.5" y="16.2" width="1.8" height="2.8" rx="0.3" fill="#e94f4f" stroke="' + ink + '" stroke-width="0.3"/><rect x="12.8" y="17.2" width="1.2" height="0.35" fill="#fff0c4"/><rect x="12.8" y="18.1" width="1.2" height="0.35" fill="#fff0c4"/></g>';
  }
  if (id === 'bow') {
    return '<g><path d="M8.8 2.6 L6.2 1.2 L6.2 4 Z M11.2 2.6 L13.8 1.2 L13.8 4 Z" fill="#ff7eb6" stroke="' + ink + '" stroke-width="0.3" stroke-linejoin="round"/><circle cx="10" cy="2.6" r="0.8" fill="#ffd0e4" stroke="' + ink + '" stroke-width="0.3"/></g>';
  }
  if (id === 'flower') {
    return '<g><circle cx="15.6" cy="4.6" r="1" fill="#fff3a8" stroke="' + ink + '" stroke-width="0.25"/><circle cx="14.6" cy="3.8" r="0.9" fill="#ff9ec4" stroke="' + ink + '" stroke-width="0.25"/><circle cx="16.4" cy="3.8" r="0.9" fill="#ff9ec4" stroke="' + ink + '" stroke-width="0.25"/><circle cx="15" cy="5.4" r="0.9" fill="#ff9ec4" stroke="' + ink + '" stroke-width="0.25"/><circle cx="16.2" cy="5.4" r="0.9" fill="#ff9ec4" stroke="' + ink + '" stroke-width="0.25"/><circle cx="15.55" cy="4.55" r="0.75" fill="#ffd84d"/></g>';
  }
  return '';
}

// 本地像素工坊：免费模型不可用时，根据提示词里的关键词给宠物叠加像素服饰
export function buildOutfitSVG(type, prompt) {
  const p = String(prompt || '');
  const sprite = PET_SPRITES[type] || PET_SPRITES.dragon;
  const palette = sprite.palette;
  const ink = palette.k || '#241a2d';
  const picks = [];
  if (/帽|hat|cap|crown|皇冠|王冠|头饰/i.test(p)) picks.push('crown');
  if (/眼镜|墨镜|glass|sunglass|goggle/i.test(p)) picks.push('glasses');
  if (/围巾|scarf|披风|cape|斗篷|领结|领带|tie/i.test(p)) picks.push('scarf');
  if (/蝴蝶结|bow|头花|花|flower|蝴蝶|butterfly/i.test(p)) picks.push('bow');
  if (/项链|项圈|collar|铃铛|bell/i.test(p)) picks.push('collar');
  if (/翼|翅膀|wings|angel/i.test(p)) picks.push('wings');
  if (!picks.length) picks.push('crown', 'bow');
  let extras = accessorySVG(picks.includes('crown') ? 'crown' : 'none', palette);
  if (picks.includes('glasses')) extras += accessorySVG('glasses', palette);
  if (picks.includes('scarf')) extras += accessorySVG('scarf', palette);
  if (picks.includes('bow')) extras += accessorySVG('bow', palette);
  if (picks.includes('wings')) extras += '<g fill="#ffe9b0" stroke="' + ink + '" stroke-width="0.3"><path d="M4 8 L0.6 4.5 L1 9 L3.4 11 Z"/><path d="M16 8 L19.4 4.5 L19 9 L16.6 11 Z"/></g>';
  if (picks.includes('collar')) extras += '<g><rect x="7" y="15.6" width="6" height="0.9" rx="0.4" fill="#7c5cff"/><circle cx="10" cy="17" r="0.9" fill="#ffd84d" stroke="' + ink + '" stroke-width="0.25"/></g>';
  let rects = '';
  for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) {
    const ch = sprite.grid[y][x];
    if (ch === '.' || !palette[ch]) continue;
    rects += '<rect x="' + x + '" y="' + y + '" width="1.01" height="1.01" fill="' + palette[ch] + '"/>';
  }
  const deco = '<rect width="20" height="20" fill="#fff4dc"/><g opacity="0.5" fill="#ffd9a0"><rect x="1" y="1" width="2" height="2"/><rect x="17" y="3" width="2" height="2"/><rect x="3" y="17" width="1.5" height="1.5"/><rect x="15" y="16" width="2.5" height="2.5"/></g>';
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" width="512" height="512" shape-rendering="crispEdges">' + deco + rects + extras + '</svg>';
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
