"""为江岸智巡 README 生成封面横幅（亮色、暗色两版）和 10 张赛题预览卡。

用法：在仓库根目录运行
    python3 docs/readme/make_art.py . --fonts <字体目录>
需要 Pillow。字体目录里要有 MaShanZheng.ttf（马善政楷书）和 NotoSansSC-VF.ttf（思源黑体可变字重），
两者都是 SIL OFL 1.1，可从 github.com/googlefonts/mashanzheng 和 github.com/notofonts/noto-cjk 获取；字体不放进仓库。
素材只用仓库里已有的图：public/art/plan.png（ImageGen 生成的街区俯瞰图）做底，
docs/倒序讲解/ 和 docs/验收/运行截图/ 里的应用截图（2026-12-18 拍摄，示例图为 AI 合成）。
输出：docs/readme/banner-light.jpg、banner-dark.jpg、preview-01.jpg … preview-10.jpg。
"""
import argparse
import os

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont, ImageOps

ap = argparse.ArgumentParser()
ap.add_argument('root')
ap.add_argument('--fonts', required=True)
args = ap.parse_args()
ROOT = args.root
OUT = os.path.join(ROOT, 'docs', 'readme')
os.makedirs(OUT, exist_ok=True)
BRUSH = os.path.join(args.fonts, 'MaShanZheng.ttf')
SANS = os.path.join(args.fonts, 'NotoSansSC-VF.ttf')


def brush(size):
    return ImageFont.truetype(BRUSH, size)


def sans(size, weight=400):
    f = ImageFont.truetype(SANS, size)
    f.set_variation_by_axes([weight])
    return f


def src(*parts):
    return os.path.join(ROOT, *parts)


# 配色取自应用界面：深海军蓝底、青色强调、琥珀色预警
NAVY = (8, 21, 37)
NAVY_2 = (13, 31, 51)
CYAN = (62, 228, 226)
TEAL_DEEP = (12, 110, 118)
AMBER = (249, 179, 83)
SAVE = dict(quality=85, optimize=True, progressive=True)


def spaced(d, xy, text, font, fill, gap):
    x, y = xy
    for ch in text:
        d.text((x, y), ch, font=font, fill=fill)
        x += d.textlength(ch, font=font) + gap
    return x


def seal(d, x, y, s, bg, fg):
    d.rounded_rectangle((x, y, x + s, y + s), radius=int(s * .16), fill=bg)
    f = brush(int(s * .78))
    w = d.textlength('巡', font=f)
    d.text((x + (s - w) / 2, y + s * .06), '巡', font=f, fill=fg)


def hfade(size, color, a0, a1, x_end):
    """左侧实色、向右渐隐的遮罩，保证文字区干净。"""
    w, h = size
    layer = Image.new('RGBA', size, color + (0,))
    mask = Image.new('L', (w, 1))
    for x in range(w):
        t = min(1, x / x_end)
        mask.putpixel((x, 0), int(a0 + (a1 - a0) * (t ** 1.6)))
    layer.putalpha(mask.resize(size))
    return layer


# ---------- 封面横幅 ----------
BW, BH = 1252, 370


def plan_strip():
    im = Image.open(src('public', 'art', 'plan.png')).convert('RGB')
    im = im.resize((BW, round(im.size[1] * BW / im.size[0])), Image.LANCZOS)
    top = 40                      # 让右上的江面和大桥留在画面里
    return im.crop((0, top, BW, top + BH))


def banner(dst, night):
    base = plan_strip()
    if night:
        base = Image.blend(base, Image.new('RGB', base.size, NAVY), .25).convert('RGBA')
        base.alpha_composite(hfade(base.size, NAVY, 236, 40, 820))
        title_c, sub_c, tag_c, note_c = (236, 248, 250), (214, 232, 238), CYAN, (140, 170, 190)
        seal_bg, seal_fg = CYAN, NAVY
    else:
        g = ImageOps.autocontrast(base.convert('L'), cutoff=1)
        base = ImageOps.colorize(g, black=(170, 196, 210), white=(250, 252, 253)).convert('RGBA')
        base.alpha_composite(hfade(base.size, (248, 251, 252), 240, 30, 820))
        title_c, sub_c, tag_c, note_c = (10, 42, 66), (20, 48, 70), TEAL_DEEP, (84, 106, 126)
        seal_bg, seal_fg = TEAL_DEEP, (255, 255, 255)
    d = ImageDraw.Draw(base)
    x0 = 74
    f = brush(140)
    d.text((x0, 30), '江岸智巡', font=f, fill=title_c)
    tw = d.textlength('江岸智巡', font=f)
    seal(d, x0 + tw + 16, 56, 52, seal_bg, seal_fg)
    spaced(d, (x0 + 4, 196), '街区、景区巡查图片的本机研判与复核', sans(32, 500), sub_c, 4)
    tag_end = spaced(d, (x0 + 4, 252), '大客流 · 车流 · 倒地 · 冲突 · 聚集 · 刀具 · 轨迹 · 遮面 · 查图 · 看板',
                     sans(19, 500), tag_c, 1)
    d.text((x0 + 4, 306), 'SAIG 黑客松 · 赛题 #01–#10　｜　底图与示例图为 AI 生成，场景、时间和点位均为模拟',
           font=sans(16, 400), fill=note_c)
    # 右侧江面上放一张 #10 综合看板的真实截图
    sx, sy = max(850, int(tag_end) + 36), 62
    sw = BW - 46 - sx
    shot = Image.open(src('docs', '倒序讲解', '10.jpg')).convert('RGB').resize((sw, round(sw * 900 / 1440)), Image.LANCZOS)
    edge = (120, 150, 170) if not night else (52, 86, 112)
    framed = Image.new('RGB', (shot.size[0] + 4, shot.size[1] + 4), edge)
    framed.paste(shot, (2, 2))
    m = Image.new('L', framed.size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, framed.size[0] - 1, framed.size[1] - 1), radius=12, fill=255)
    sh = Image.new('RGBA', (framed.size[0] + 80, framed.size[1] + 80), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle((40, 50, 40 + framed.size[0], 50 + framed.size[1]), radius=12,
                                         fill=(0, 0, 0, 150 if night else 70))
    base.alpha_composite(sh.filter(ImageFilter.GaussianBlur(16)), (sx - 40, sy - 40))
    base.paste(framed, (sx, sy), m)
    d.text((sx + 2, sy + framed.size[1] + 10), '#10 综合看板 · 应用截图', font=sans(14, 400), fill=note_c)
    base.convert('RGB').save(os.path.join(OUT, dst), **SAVE)


banner('banner-light.jpg', False)
banner('banner-dark.jpg', True)

# ---------- 预览卡 ----------
CW, CH = 1600, 900
D1 = ('docs', '倒序讲解')
D2 = ('docs', '验收', '运行截图')


def rounded(im, r):
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, im.size[0] - 1, im.size[1] - 1), radius=r, fill=255)
    out = Image.new('RGBA', im.size)
    out.paste(im.convert('RGBA'), (0, 0), m)
    return out, m


def place(card, path, box_w=None, box_h=None, xy=(0, 0), r=14, crop_h=None, phone=False):
    im = Image.open(path).convert('RGB')
    if crop_h and im.size[1] > crop_h:   # 手机长截图只取首屏，不拉伸
        im = im.crop((0, 0, im.size[0], crop_h))
    if box_w:
        im = im.resize((box_w, round(im.size[1] * box_w / im.size[0])), Image.LANCZOS)
    else:
        im = im.resize((round(im.size[0] * box_h / im.size[1]), box_h), Image.LANCZOS)
    pad = 9 if phone else 2
    frame = Image.new('RGB', (im.size[0] + pad * 2, im.size[1] + pad * 2), (30, 52, 74) if not phone else (4, 10, 18))
    inner, m = rounded(im, r)
    frame.paste(inner, (pad, pad), m)
    img, m = rounded(frame, r + pad)
    if phone:   # 手机外框加一圈细亮边
        ImageDraw.Draw(img).rounded_rectangle((0, 0, img.size[0] - 1, img.size[1] - 1), radius=r + pad,
                                              outline=(70, 104, 130), width=2)
    sh = Image.new('RGBA', (img.size[0] + 100, img.size[1] + 100), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle((50, 62, 50 + img.size[0], 62 + img.size[1]), radius=r + pad,
                                         fill=(0, 0, 0, 150))
    sh = sh.filter(ImageFilter.GaussianBlur(22))
    card.alpha_composite(sh, (xy[0] - 50, xy[1] - 50))
    card.paste(img, xy, m)


def backdrop():
    card = Image.new('RGBA', (CW, CH), NAVY + (255,))
    grad = Image.new('L', (1, CH))
    for y in range(CH):
        grad.putpixel((0, y), int(255 * y / CH))
    low = Image.new('RGBA', (CW, CH), (4, 13, 26, 255))
    low.putalpha(grad.resize((CW, CH)))
    card.alpha_composite(low)
    plan = Image.open(src('public', 'art', 'plan.png')).convert('RGBA')
    plan = plan.resize((CW, round(plan.size[1] * CW / plan.size[0])), Image.LANCZOS)
    ax = Image.new('L', (plan.size[0], 1))
    for x in range(plan.size[0]):          # 左侧文字区几乎不透出底图
        ax.putpixel((x, 0), int(16 + 50 * min(1, max(0, (x - 380) / 700))))
    ay = Image.new('L', (1, plan.size[1]))
    for y in range(plan.size[1]):          # 上沿渐入，不留硬边
        ay.putpixel((0, y), int(255 * min(1, y / 260)))
    plan.putalpha(ImageChops.multiply(ax.resize(plan.size), ay.resize(plan.size)))
    card.alpha_composite(plan, (0, CH - plan.size[1] + 60))
    return card


LOCAL = 'local'
SAIG = 'saig'
CARDS = [
    ('01', '大客流', '大客流风险识别与预警', '画区计数，四级密度预警',
     ['统计区内 18 人，四级阈值在界面上改', '10 分钟趋势按斜率中位数外推，标明不是实测', '自测计数未达标（误差约 22%），只作提示'],
     (LOCAL, '本机 RT-DETR · Apple Vision'),
     (D1, '01.jpg'), (D1, 'mobile-01.jpg'), ''),
    ('02', '车流穿行', '车流与穿行识别', '三类目标分开计，禁行区即时提示',
     ['机动车、非机动车、行人分开计数', '步行区、禁行区在画面上画，保存即重算', '位移是画幅比例，不是真实车速'],
     (LOCAL, '本机 RT-DETR · Apple Vision'),
     (D1, '02.jpg'), (D2, '02-3-大图核查.jpg'), ''),
    ('03', '倒地识别', '疑似倒地识别', '超过设定时长才提示疑似倒地',
     ['默认严格超过 10 秒才提示，界面可改', '间隔超过 5 秒或人站起，就重新计时', '坐下、系鞋带、蹲姿拍照对照都判正常'],
     (LOCAL, '本机 RT-DETR · CLIP · Apple Vision'),
     (D1, '03.jpg'), (D1, '对照-03.jpg'), ''),
    ('04', '冲突复核', '疑似肢体冲突复核', '接触和动作语义同时成立才提示',
     ['12 张分镜中第 6–9 张触发「待甄别」', '玩闹、拥抱、跳舞、表演四张对照都不报', '前后各取 5 张证据，提交后 11 张入库'],
     (LOCAL, '本机 RT-DETR · CLIP · Apple Vision'),
     (D1, '04.jpg'), (D1, '对照-04.jpg'), ''),
    ('05', '异常聚集', '异常聚集识别', '人数突增、持续围聚两条规则',
     ['两分钟净增 14 人，超过设定的 8 人即提示', '不少于 10 人持续 120 秒，提示持续围聚', '排队区、表演区、活动时段三种白名单'],
     (LOCAL, '本机 RT-DETR · Apple Vision'),
     (D1, '05.jpg'), (D2, '05-4-对照与规则.jpg'), ''),
    ('06', '刀具复核', '刀具类物品复核', '刀类框加图文对照，抑制长条物',
     ['菜刀有刀类框，判「疑似刀具类物品」', '雨伞有刀类框，但图文对照不支持，判为已抑制', '召回未达标（5/18），手持小刀可能漏检'],
     (LOCAL, '本机 RT-DETR · CLIP 图文对照'),
     (D1, '06.jpg'), (D1, '对照-06.jpg'), ''),
    ('07', '轨迹溯源', '跨点位图片轨迹溯源', '外观相似的图跨点位找出，连成路线',
     ['裁剪后用本机 CLIP 外观嵌入比对，不用人脸', '阈值 78%：4 个点位各找到 1 张，80%–84%', '相似度不等于身份，结果只是候选'],
     (LOCAL, '本机 RT-DETR · CLIP 外观嵌入'),
     (D1, '07.jpg'), (D1, '07-行李.jpg'), '截图早于改用 CLIP 外观嵌入，界面仍是旧版色块和 65% 阈值'),
    ('08', '遮面提示', '特殊装束与遮面提示', '默认关闭，只在允许时段手动开启',
     ['单人、位置不变，遮挡持续 30 秒才提示', '大件包裹要形状和语义同时满足', '不做人脸识别，不按服装、民族、宗教标记'],
     (LOCAL, '本机 RT-DETR · CLIP · Apple Vision'),
     (D1, '08.jpg'), (D1, '08-大件.jpg'), ''),
    ('09', '一句话查图', '一句话查图', '中文一句话，SAIG 拆成检索条件',
     ['SAIG 只收查询句，返回的 JSON 逐项校验', '本机 CLIP 比对，示例返回 5 张候选', '可按点位、时段筛选，一键导出 ZIP'],
     (SAIG, 'SAIG · qwen4-max 解析'),
     (D1, '09.jpg'), (D2, '09-4-点位过滤.jpg'), '截图早于接入 SAIG，界面上还没有「SAIG 解析」标签'),
    ('10', '统一看板', '统一预警与人工复核看板', '九题提示统一入库，交人工复核',
     ['提示列表、示意街区、截图三栏联动', '确认 / 误报 / 已处置，每步写进处置记录', '日报叙述由 SAIG 撰写，数字逐个核对'],
     (SAIG, 'SAIG · qwen4-max 撰写日报叙述'),
     (D1, '10.jpg'), (D1, 'mobile-10.jpg'), '截图早于接入 SAIG，界面上还没有「SAIG 撰写」标签'),
]

# 标签下一行写明模型用在哪、发出去的是什么
CHIP_NOTE = {
    '09': '只发查询句文字，图片不出本机',
    '10': '只发统计数字，叙述里的数字逐个核对',
}

for no, short, full, sub, bullets, (kind, chip), main, second, caveat in CARDS:
    card = backdrop()
    d = ImageDraw.Draw(card)
    x = 72
    pf = sans(26, 700)
    pw = d.textlength(f'#{no}', font=pf)
    d.rounded_rectangle((x, 84, x + pw + 34, 126), radius=21, fill=CYAN)
    d.text((x + 17, 88), f'#{no}', font=pf, fill=NAVY)
    d.text((x + pw + 50, 90), full, font=sans(22, 500), fill=(138, 163, 184))
    bf = brush(104 if len(short) <= 4 else 96)
    d.text((x - 4, 150), short, font=bf, fill=CYAN)
    d.text((x, 290), sub, font=sans(27, 600), fill=(232, 240, 246))
    y = 350
    for b in bullets:
        d.ellipse((x + 2, y + 13, x + 12, y + 23), fill=CYAN)
        d.text((x + 26, y), b, font=sans(21, 400), fill=(178, 196, 210))
        y += 48
    cf = sans(18, 600)
    cw = d.textlength(chip, font=cf)
    if kind == SAIG:
        fill, line, dot, txt = (14, 58, 56), (62, 200, 190), (75, 228, 182), (150, 244, 226)
    else:
        fill, line, dot, txt = (18, 38, 60), (64, 98, 128), (120, 160, 190), (176, 202, 222)
    d.rounded_rectangle((x, 512, x + cw + 50, 552), radius=20, fill=fill, outline=line)
    d.ellipse((x + 18, 527, x + 28, 537), fill=dot)
    d.text((x + 37, 520), chip, font=cf, fill=txt)
    note = CHIP_NOTE.get(no, '本题不调用 SAIG，图片只在本机推理')
    d.text((x + 4, 566), note, font=sans(16, 400), fill=(140, 164, 184))
    dirs = sorted({'/'.join(main[0]), '/'.join(second[0])})
    muted = (112, 136, 158)
    d.text((x, CH - 104), '截图来自本仓库 ' + '、'.join(dirs), font=sans(15, 400), fill=muted)
    d.text((x, CH - 78), '2026-12-18 拍摄 · 示例图为 AI 合成 · 数据均为模拟', font=sans(15, 400), fill=muted)
    if caveat:
        d.text((x, CH - 52), caveat, font=sans(15, 500), fill=AMBER)
    mp = src(*main[0], main[1])
    sp = src(*second[0], second[1])
    sw, sh_ = Image.open(sp).size
    place(card, mp, box_w=900, xy=(640, 110), r=12)
    if sh_ > sw:   # 手机竖屏：叠在桌面截图左下
        place(card, sp, box_h=560, xy=(560, 300), r=30, crop_h=844, phone=True)
    else:          # 两张桌面：小图叠在左下
        place(card, sp, box_w=470, xy=(560, 560), r=10)
    card.convert('RGB').save(os.path.join(OUT, f'preview-{no}.jpg'), **SAVE)

print(sorted(f for f in os.listdir(OUT) if f.endswith('.jpg')))
