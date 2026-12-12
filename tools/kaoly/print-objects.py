"""Generate Kaoly's printable objects and their orthographic product views (NumPy, Pillow)."""
from io import BytesIO
from pathlib import Path
from struct import pack
from zipfile import ZipFile, ZIP_DEFLATED
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

DEST = Path(__file__).resolve().parents[2] / 'kaoly/merch/objets'
DEST.mkdir(exist_ok=True)
ANGLES = np.arange(144) * (2 * np.pi / 144)

def oval(rx, ry, exponent=2.4):
    def axis(v):
        return np.sign(v) * np.abs(v) ** (2 / exponent)
    return np.column_stack((rx * axis(np.cos(ANGLES)), ry * axis(np.sin(ANGLES))))

def ring(xy, z):
    return np.column_stack((xy, np.broadcast_to(z, len(xy))))

def loft(rings, through=False):
    """Follow a CCW profile from the bottom perimeter, around the rim, to the inside."""
    n = len(ANGLES)
    verts = list(np.concatenate(rings))
    faces = []
    for row in range(len(rings) if through else len(rings)-1):
        for i in range(n):
            j = (i+1) % n
            here, nxt = row*n, ((row+1) % len(rings))*n
            faces.extend([(here+i, here+j, nxt+j), (here+i, nxt+j, nxt+i)])
    if not through:
        for idx, bottom in [(0, True), (len(rings)-1, False)]:
            center = len(verts)
            verts.append(rings[idx].mean(axis=0))
            for i in range(n):
                tri = (center, idx*n+i, idx*n+(i+1)%n)
                faces.append(tri[::-1] if bottom else tri)
    return np.asarray(verts), np.asarray(faces)

def valet():
    # The long wall drops at the front for sliding a ring or keys out with one finger.
    thumb = np.maximum(0, -np.sin(ANGLES))**12
    profile = [(46.6,29.6,0,0), (47.4,30.4,.8,0), (48.2,31.2,3,0),
               (49,32,12.4,5), (48.4,31.4,13,5), (46.4,29.4,13,5),
               (45.7,28.7,12.3,5), (44,27,5,0), (43,26,3.8,0), (41.7,24.7,3.2,0)]
    return loft([ring(oval(x,y),z-drop*thumb) for x,y,z,drop in profile])

def key_tag():
    # The closed inner wall connects both faces of the tag around a 5.2 mm eyelet.
    hole = oval(2.6,2.6,2) + [-14,0]
    outer = oval(21.3,11.3,2.65)
    rings = [ring(outer,0),ring(oval(22,12,2.65),.7),ring(oval(22,12,2.65),2.6)]
    rings += [ring(outer,3.2),ring(hole,3.2),ring(hole,.4),ring(oval(3,3,2)+[-14,0],0)]
    vertices, triangles = loft(rings, through=True)
    # Cut the top and bevels along the exact edges of both ribs before giving them height.
    # Shared intersections keep the ridges straight and the result one closed shell.
    cuts = [c+d for c in (5,10) for d in (-1.25,-.65,.65,1.25)]
    output, ids, faces = [], {}, []
    def position(p):
        return p[0]+.36*p[1]
    def vertex(p):
        x,y,z = p
        ramp = np.clip((1.25-min(abs(position(p)-5),abs(position(p)-10)))/.6,0,1)
        key = tuple(np.round([x,y,z+ramp*np.clip((z-2.6)/.6,0,1)],6))
        if key not in ids:
            ids[key]=len(output)
            output.append(key)
        return ids[key]
    def clip(poly, limit, sign):
        part = []
        for a,b in zip(poly,poly[1:]+poly[:1]):
            da,db = sign*(position(a)-limit), sign*(position(b)-limit)
            if da >= 0: part.append(a)
            if da*db < 0: part.append(a+(b-a)*da/(da-db))
        return part
    for tri in vertices[triangles]:
        parts=[list(tri)]
        for cut in cuts:
            split=[]
            for poly in parts:
                bounds=[position(v) for v in poly]
                if min(bounds)<cut<max(bounds):
                    split.extend([clip(poly,cut,1),clip(poly,cut,-1)])
                else: split.append(poly)
            parts=split
        for poly in parts:
            points=[vertex(v) for v in poly]
            for i in range(1,len(points)-1):
                f=(points[0],points[i],points[i+1])
                if len(set(f))==3: faces.append(f)
    return np.asarray(output),np.asarray(faces)

def validate(verts, faces):
    triangles = verts[faces]
    normals = np.cross(triangles[:,1]-triangles[:,0],triangles[:,2]-triangles[:,0])
    areas = np.linalg.norm(normals,axis=1)
    assert np.min(areas) > 1e-8
    edges = np.concatenate([faces[:,[0,1]],faces[:,[1,2]],faces[:,[2,0]]])
    unique, counts = np.unique(np.sort(edges,axis=1),axis=0,return_counts=True)
    assert counts.min() == counts.max() == 2
    assert len(np.unique(edges,axis=0)) == len(edges)
    # Vertices and faces come from one continuous loft. Check connectivity in the exported mesh.
    neighbors = [set() for _ in verts]
    for a,b in unique:
        neighbors[a].add(b); neighbors[b].add(a)
    seen, pending = {0}, [0]
    while pending:
        for n in neighbors[pending.pop()] - seen:
            seen.add(n); pending.append(n)
    assert len(seen) == len(verts)
    volume = np.einsum('ij,ij->',triangles[:,0],normals)/6
    assert volume > 0 and abs(verts[:,2].min()) < 1e-6
    return normals/areas[:,None], volume

def save_models(slug, verts, faces, normals):
    data = BytesIO()
    data.write(b'KAOLY | millimetres'.ljust(80,b' ')+pack('<I',len(faces)))
    for normal, tri in zip(normals,verts[faces]):
        data.write(pack('<12fH', *normal, *tri.ravel(), 0))
    (DEST/(slug+'.stl')).write_bytes(data.getvalue())
    vs = ''.join('<vertex x="%.6f" y="%.6f" z="%.6f"/>' % tuple(v) for v in verts)
    fs = ''.join('<triangle v1="%d" v2="%d" v3="%d"/>' % tuple(f) for f in faces)
    model = ('<model unit="millimeter" xml:lang="fr" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">'
             '<resources><object id="1" type="model"><mesh><vertices>'+vs+'</vertices><triangles>'+fs+
             '</triangles></mesh></object></resources><build><item objectid="1"/></build></model>')
    with ZipFile(DEST/(slug+'.3mf'),'w',ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>')
        z.writestr('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rel0" Target="/3D/3dmodel.model" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>')
        z.writestr('3D/3dmodel.model',model)

def render(slug, verts, faces, normals, pigment, background):
    width, height = 1440,1080
    yaw, pitch = np.radians([29,38])
    right = np.array([np.cos(yaw),np.sin(yaw),0])
    camera = np.array([np.sin(yaw)*np.cos(pitch),-np.cos(yaw)*np.cos(pitch),np.sin(pitch)])
    up = np.cross(camera,right)
    xy = np.column_stack((verts@right,-verts@up))
    scale = min(width*.79/np.ptp(xy[:,0]), height*.75/np.ptp(xy[:,1]))
    offset = np.array([width*.5,height*.50])-scale*(xy.max(axis=0)+xy.min(axis=0))/2
    points = xy*scale + offset
    # Ground shadow from the same geometry, projected along the studio key light.
    projected = verts.copy()
    projected[:,:2] += projected[:,2,None]*[.48,.24]
    projected[:,2] = 0
    shadow_pts = np.column_stack((projected@right,-projected@up))*scale+offset
    mask=Image.new('L',(width,height)); pen=ImageDraw.Draw(mask)
    for tri in shadow_pts[faces]:
        pen.polygon([tuple(p) for p in tri],fill=105)
    bg = Image.new('RGB',(width,height),background)
    bg.paste(tuple(int(c*.58) for c in background),(0,0,width,height),mask.filter(ImageFilter.GaussianBlur(width*.012)))
    pen=ImageDraw.Draw(bg)
    key=np.array([-.55,-.58,.85]);key/=np.linalg.norm(key)
    half=key+camera;half/=np.linalg.norm(half)
    light=.51+.58*np.maximum(normals@key,0)
    colors=np.clip(np.array(pigment)*light[:,None]+(13*np.maximum(normals@half,0)**18)[:,None],0,255).astype('uint8')
    for f in np.argsort((verts@camera)[faces].mean(axis=1)):
        if normals[f]@camera > 0:
            pen.polygon([tuple(p) for p in points[faces[f]]],fill=tuple(colors[f]))
    bg.resize((800,600),Image.Resampling.LANCZOS).save(DEST/(slug+'.webp'),quality=88)

if __name__ == '__main__':
    for slug,create,pigment,bg in [('ovale',valet,[48,58,77],(217,215,205)),
                                   ('double-trait',key_tag,[224,167,47],(44,55,78))]:
        v,f=create(); normals,volume=validate(v,f)
        save_models(slug,v,f,normals);render(slug,v,f,normals,pigment,bg)
        print(slug, 'mm',np.ptp(v,axis=0).round(2),'triangles',len(f),'volume cm3',round(volume/1000,1))
