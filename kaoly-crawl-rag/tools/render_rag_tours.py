"""Render both 30-second guided GIFs: python tools/render_rag_tours.py [en|fr].

Requires Python 3.10+ and Pillow built with FreeType/WOFF2 support.
The original flyers and OFL-licensed Geist fonts are read from site/assets.
"""
import argparse
import math
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFont

ASSETS = Path(__file__).resolve().parents[1] / "site" / "assets"
WIDTH, HEIGHT = 624, 1323
FRAME_MS, TOTAL_MS, TRANSITION_MS = 80, 30000, 800
WHITE, INK, SOFT, GRAY = "#ffffff", "#171719", "#535357", "#dadadd"
ORANGE = "#fc762f"
POSTER = (376, 797, 752)
POSTER_BOUNDS = (0, 0, 752, 1594)

@dataclass(frozen=True)
class Shot:
    start: int
    camera: tuple
    focus: tuple
    en: tuple
    fr: tuple
    traces: tuple = ()
    end_camera: tuple | None = None

SHOTS = [
    Shot(1280, (196,454,416), (30,378,364,539),
         ("Read the policy", "This example charges a fee below 70% battery."),
         ("Lire les conditions", "Dans cet exemple, la recharge est facturée sous 70 %."),
         ),
    Shot(3840, (197,601,414), (29,530,366,673),
         ("Index the passage", "Store its vector, original text and source together."),
         ("Indexer le passage", "Conserver ensemble le vecteur, le texte et sa source."),
         (((195,534),(195,563)),)),
    Shot(6400, (554,454,416), (386,378,723,539),
         ("Read the question", "Does a fee apply if the car comes back at 50%?"),
         ("Lire la question", "Y a-t-il des frais si la batterie est à 50 % au retour ?")),
    Shot(8960, (554,602,414), (386,530,723,673),
         ("Embed the question", "Turn the question into a vector in the same space."),
         ("Encoder la question", "Transformer la question en vecteur dans le même espace."),
         (((552,534),(552,563)),)),
    Shot(11440, (375,739,754), (28,675,723,856),
         ("Compare the vectors", "Look for stored passages close to the question in meaning."),
         ("Comparer les vecteurs", "Chercher les passages dont le sens est proche de la question."),
         (((195,686),(195,710),(374,710),(374,742)),
          ((552,686),(552,710),(374,710),(374,742)))),
    Shot(14400, (375,973,754), (31,878,722,1073),
         ("Find the closest passage", "“Recharge fee” is closer to the question than “Lost keys.”"),
         ("Trouver le passage pertinent", "« Frais de recharge » est plus proche de la question que « Clés perdues »."),
         (((104,977),(158,1017)),),(224,992,452)),
    Shot(17920, (375,1181,752), (28,1063,722,1284),
         ("Add the original text", "Send both the question and the full passage to the model."),
         ("Ajouter le texte d’origine", "Fournir au modèle la question et le passage complet."),
         (((374,1070),(374,1097)),)),
    Shot(21600, (375,1390,751), (28,1278,722,1486),
         ("Answer with a source", "50% is below 70%. The answer cites the example clause, § 4.2."),
         ("Répondre et citer la source", "50 % est inférieur à 70 %. La réponse s’appuie sur le § 4.2 de l’exemple."),
         (((374,1280),(374,1310)),)),
    Shot(25200, (355,1546,674), (31,1516,718,1586),
         ("Reuse the index", "The next question can use it again. Update passages that change."),
         ("Réutiliser l’index", "Il servira aux prochaines questions. Actualiser les passages modifiés.")),
]
OUTRO = 28240

@lru_cache(maxsize=32)
def face(size, weight=450, mono=False):
    f = ImageFont.truetype(str(ASSETS / ("GeistMono.woff2" if mono else "Geist.woff2")),size)
    f.set_variation_by_axes([weight])
    return f

def clamp(x):
    return min(1.0, max(0.0, x))

def ease(x):
    x = clamp(x)
    return x*x*(3-2*x)

def mix(first, second, t):
    return tuple(a + (b-a)*t for a,b in zip(first,second))

def lines(text,font,max_width):
    result = []
    for word in text.split():
        if result and font.getlength(result[-1]+" "+word) <= max_width:
            result[-1] += " "+word
        else:
            result.append(word)
    return result

def palette(image):
    small = image.resize((376,797),Image.Resampling.LANCZOS)
    sampled = small.quantize(192,method=Image.Quantize.MEDIANCUT).getpalette()[:192*3]
    for i in range(32):
        v = round(i*255/31)
        sampled.extend((v,v,v))
    for i in range(32):
        t = i/31
        sampled.extend(round(255+(v-255)*t) for v in (252,118,47))
    p = Image.new("P",(1,1))
    p.putpalette(sampled)
    return p

def draw_trace(draw,points,progress):
    distances = [math.dist(a,b) for a,b in zip(points,points[1:])]
    remaining = sum(distances)*progress
    for (a,b),length in zip(zip(points,points[1:]),distances):
        if remaining <= 0: break
        head = mix(a,b,min(1,remaining/length))
        draw.line([a,head],fill=ORANGE,width=4)
        remaining -= length
        if remaining <= 0:
            x,y = head
            draw.ellipse((x-5,y-5,x+5,y+5), fill=ORANGE)
            break

def caption(draw,lang,index,top):
    shot = SHOTS[index]
    title,description = shot.en if lang=="en" else shot.fr
    draw.text((34,top+42),f"{index+1:02d}",font=face(39,600,True),fill=ORANGE,anchor="lm")
    draw.text((101,top+42)," /  09",font=face(22,500,True),fill=SOFT,anchor="lm")
    draw.line((34,top+83,WIDTH-34,top+83),fill=GRAY,width=2)
    title_font = face(40,630)
    if title_font.getlength(title)> WIDTH-68:
        title_font=face(35,630)
    draw.text((34,top+121),title,fill=INK,font=title_font,anchor="lm")
    body=face(32,440)
    wrapped=lines(description,body,WIDTH-72)
    assert len(wrapped)<=4 and all(body.getlength(s)<=WIDTH-72 for s in wrapped)
    for n,line in enumerate(wrapped):
        draw.text((34,top+185+43*n),line,font=body,fill=INK,anchor="lm")

def camera_for(shot,elapsed):
    if shot.end_camera is None: return shot.camera
    return mix(shot.camera,shot.end_camera,ease((elapsed-1250)/1350))

def render(lang):
    src = Image.open(ASSETS/f"Kaoly-RAG-{lang.upper()}.png").convert("RGB")
    scale = src.width/752
    assert abs(src.height/1594-scale)<0.001
    full = src.resize((WIDTH,HEIGHT),Image.Resampling.LANCZOS)
    # Reuse the graphic’s actual square-arrow mark in every tour header.
    logo = src.crop(tuple(round(n*scale) for n in (33,27,69,63))).resize(
        (36,36),Image.Resampling.LANCZOS)
    colors = palette(src)
    # Preserve the title frame's complete layout and allocate its own GIF palette.
    poster = full.quantize(256,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.NONE)
    white_index = Image.new("RGB",(1,1),"white").quantize(
        palette=colors,dither=Image.Dither.NONE).getpixel((0,0))
    tour_palette = colors.getpalette()
    tour_palette[white_index*3:white_index*3+3] = [255,255,255]
    frames=[]; durations=[]
    last_key=None
    for ms in range(0,TOTAL_MS,FRAME_MS):
        index = max([i for i,s in enumerate(SHOTS) if ms >= s.start],default=-1)
        outro = ms>=OUTRO
        age = ms-(OUTRO if outro else SHOTS[index].start if index>=0 else 0)
        t = ease(age/TRANSITION_MS)
        if index==-1 or (outro and t==1):
            key=("poster",)
            if key!=last_key: frame=poster
        else:
            shot = SHOTS[index]
            prev = shot if outro else SHOTS[index-1] if index else None
            initial = (prev.end_camera or prev.camera) if prev else POSTER
            target = POSTER if outro else camera_for(shot,age)
            camera=mix(initial,target,t)
            focus=mix(prev.focus if prev else POSTER_BOUNDS,
                      POSTER_BOUNDS if outro else shot.focus,t)
            opened=1-t if outro else t if index==0 else 1
            trace=clamp((age-490)/780)
            if not shot.traces or outro: trace=0
            key=(index,outro,t,camera,trace)
            if key!=last_key:
                frame=Image.new("RGB",(WIDTH,HEIGHT),WHITE)
                top=round(96*opened)
                bottom=round(HEIGHT-(HEIGHT-862)*opened)
                stage_h=bottom-top
                cx,cy,cw=camera
                unit=WIDTH/cw
                left,upper=cx-cw/2,cy-stage_h/(2*unit)
                extent=tuple(v*scale for v in (left,upper,left+cw,upper+stage_h/unit))
                stage=src.transform((WIDTH,stage_h),Image.Transform.EXTENT,extent,
                                    resample=Image.Resampling.BICUBIC,fillcolor=WHITE)
                def point(x,y): return ((x-left)*unit,(y-upper)*unit)
                veil=Image.new("L",stage.size,round(210*opened))
                focus_px=(*point(*focus[:2]),*point(*focus[2:]))
                ImageDraw.Draw(veil).rounded_rectangle(focus_px,6,fill=0)
                stage.paste(WHITE,(0,0,WIDTH,stage_h),veil)
                if trace>0:
                    trace_draw=ImageDraw.Draw(stage)
                    for path in shot.traces:
                        draw_trace(trace_draw,[point(x,y) for x,y in path],trace)
                frame.paste(stage,(0,top))
                draw=ImageDraw.Draw(frame)
                if top>3:
                    header=Image.new("RGB",(WIDTH,96),WHITE)
                    hd=ImageDraw.Draw(header)
                    header.paste(logo,(33,25))
                    hd.text((77,43),"Kaoly",font=face(38,560),fill=INK,anchor="lm")
                    hd.text((WIDTH-34,43),"EMBEDDINGS / RAG",font=face(23,500,True),fill=SOFT,anchor="rm")
                    hd.line((34,87,WIDTH-34,87),fill=GRAY,width=2)
                    frame.paste(header.crop((0,96-top,WIDTH,96)),(0,0))
                if bottom<HEIGHT:
                    ui=Image.new("RGB",(WIDTH,HEIGHT-862),WHITE)
                    ud=ImageDraw.Draw(ui)
                    ud.rectangle((0,0,WIDTH,3),fill=GRAY)
                    ud.rectangle((0,0,WIDTH*(index+1)/len(SHOTS),3),fill=ORANGE)
                    source_index=index-1 if index>0 and t<.5 and not outro else index
                    caption(ud,lang,source_index,19)
                    opacity=1 if t==1 else 1-t if outro else t if index==0 else abs(2*t-1)
                    if opacity<1:
                        ui=Image.blend(Image.new("RGB",ui.size,WHITE),ui,opacity)
                    frame.paste(ui.crop((0,0,WIDTH,HEIGHT-bottom)),(0,bottom))
                frame=frame.quantize(palette=colors,dither=Image.Dither.NONE)
                frame.putpalette(tour_palette)
        if key==last_key:
            durations[-1]+=FRAME_MS
        else:
            frames.append(frame);durations.append(FRAME_MS);last_key=key
    dest=ASSETS/f"Kaoly-RAG-{lang.upper()}.gif"
    frames[0].save(dest,save_all=True,append_images=frames[1:],duration=durations,
                   loop=0,disposal=1,optimize=False,comment=b"Kaoly | kaoly.fr | RAG")
    with Image.open(dest) as result:
        assert result.size==(WIDTH,HEIGHT) and result.n_frames>=80
        assert ImageChops.difference(result.convert("RGB"),poster.convert("RGB")).getbbox() is None
        total=0
        for n in range(result.n_frames):
            result.seek(n); total+=result.info['duration']
        assert total==TOTAL_MS
    print(f"{dest.name}: {total/1000:g} s, {result.n_frames} frames, {dest.stat().st_size/1e6:.2f} MB",flush=True)

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("language",choices=["en","fr","both"],default="both",nargs="?")
    choice=parser.parse_args().language
    for language in (["en","fr"] if choice=="both" else [choice]):
        render(language)
