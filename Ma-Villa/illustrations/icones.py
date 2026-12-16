# Les objets des atouts de l'accueil : un par carte, rendus en 3D comme la villa.
#
#   blender --background --python icones.py -- <dossier_sortie> [cote] [echantillons] [nom,nom…]
#
# Méthode de SamaCommerce (apps/web/illustrations/icones.py) : des objets qu'on
# reconnaît sans lire, mêmes matières et même lumière que la villa de « Une
# journée au Sénégal », chacun cadré pour remplir son carré.
import bpy, bmesh, math, random, sys
from pathlib import Path
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from atelier import *  # noqa: E402,F403

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['.']
SORTIE = args[0]
COTE = int(args[1]) if len(args) > 1 else 336
ECHANTILLONS = int(args[2]) if len(args) > 2 else 64
CHOISIS = args[3].split(',') if len(args) > 3 else None
PI = math.pi

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
random.seed(7)


def plaque(points, ep, pos, mat, biseau=.04, rot=(0, 0, 0)):
    """Contour dessiné de face (x, z), épaissi vers l'arrière."""
    me = bpy.data.meshes.new('plaque')
    o = bpy.data.objects.new('plaque', me)
    scene.collection.objects.link(o)
    bm = bmesh.new()
    f = bm.faces.new([bm.verts.new((x, -ep / 2, z)) for x, z in points])
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=(0, ep, 0), verts=[v for v in ext['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o.location, o.rotation_euler = pos, rot
    return finir(o, mat, biseau, 4)


def segment(a, b, r, mat, r2=None, cotes=16):
    a, b = Vector(a), Vector(b)
    v = b - a
    o = cylindre(r, v.length, (a + b) / 2, mat, 0, (0, 0, 0), cotes, r2)
    o.rotation_euler = v.to_track_quat('Z', 'Y').to_euler()
    return o


def baobab(x, y, e):
    ecorce = matiere(ECORCE, .9)
    cylindre(.58 * e, 2.1 * e, (x, y, 1.05 * e), ecorce, .05 * e, (0, 0, 0), 28, .4 * e)
    sommet = Vector((x, y, 2.1 * e))
    for a, el, lg in ((0, 40, .95), (1.3, 55, .8), (2.5, 35, 1.0), (3.8, 50, .85), (5.0, 30, .9)):
        v = Vector((math.cos(a) * math.cos(math.radians(el)), math.sin(a) * math.cos(math.radians(el)), math.sin(math.radians(el))))
        bout = sommet + v * lg * e
        segment(sommet, bout, .17 * e, ecorce, .07 * e, 12)
        for _ in range(3):
            sphere(random.uniform(.14, .22) * e, bout + Vector((random.uniform(-.15, .15), random.uniform(-.15, .15), random.uniform(0, .15))) * e, matiere('#557F3E', .8))


def etoile(ep, pos, mat, r=1.25, rot=(0, 0, 0)):
    pts = [((r if k % 2 == 0 else r * .47) * math.sin(k * PI / 5), r + (r if k % 2 == 0 else r * .47) * math.cos(k * PI / 5)) for k in range(10)]
    return plaque(pts, ep, pos, mat, .12, rot)


# ─── Les objets ───

def senegal():   # Partout au Sénégal : une île, un repère, un baobab
    cylindre(1.55, .2, (0, 0, .1), matiere(OCEAN, .2), .06, cotes=64)
    cylindre(1.25, .3, (0, 0, .3), matiere(SABLE, .8), .08, cotes=64)
    sphere(.5, (-.75, -.45, .42), matiere(PALME, .7), (1, 1, .35))
    baobab(.78, .1, .62)
    repere = matiere(TERRE, .35)
    cylindre(.03, 1.25, (-.42, -.1, 1.05), repere, 0, cotes=40, r2=.52)
    sphere(.6, (-.42, -.1, 1.95), repere)
    sphere(.24, (-.42, -.63, 2.02), matiere(BLANC, .4), (1, .35, 1))


def relues():    # Annonces relues : la fiche, le tampon, la coche
    boite((2.0, 1.45, .05), (0, .1, .025), matiere(BLANC, .7), .02, (0, 0, -.12))
    for k in range(3):
        boite((1.2 - k * .3, .1, .02), (-.2 - k * .15, .45 - k * .22, .06), matiere(DALLAGE, .8), .01, (0, 0, -.12))
    # le tampon, levé au-dessus de la fiche
    boite((.95, .68, .06), (.6, .45, .78), matiere(ENCRE, .6), .02)
    boite((.95, .68, .3), (.6, .45, .96), matiere(TERRE, .4), .08)
    cylindre(.15, .5, (.6, .45, 1.32), matiere(BOIS_CLAIR, .55), .03)
    sphere(.33, (.6, .45, 1.72), matiere(BOIS, .5))
    plaque([(-1.15, .55), (-.85, .82), (-.62, .58), (-.1, 1.32), (.18, 1.08), (-.62, .08)], .22, (-.2, -.4, 0), matiere(PALME, .35), .05)


def avis():      # Avis de vrais séjours : une étoile, et la clé du séjour
    cylindre(.95, .22, (0, 0, .11), matiere(TERRE, .45), .06, cotes=64)
    etoile(.42, (0, 0, .2), matiere(OR, .3, .25), 1.05)
    cle = matiere('#C9A24A', .3, .8)
    cylindre(.24, .1, (.98, -.5, .3), cle, .03, (PI / 2, 0, 0), 40)
    boite((.7, .1, .1), (1.5, -.5, .3), cle, .03)
    boite((.08, .1, .18), (1.72, -.5, .22), cle, .02)


# ─── Prise de vue : même lumière, même angle, chaque objet remplit son carré ───
scene.world = bpy.data.worlds.new('jour')
scene.world.use_nodes = True
fond = next(x for x in scene.world.node_tree.nodes if x.type == 'BACKGROUND')
fond.inputs['Color'].default_value = hexa('#F4E6D4')
fond.inputs['Strength'].default_value = .8
lampe('AREA', (-4, -6, 7), 430, '#FFF1DE', 3.5, (0, 0, 1))
lampe('AREA', (6, -3, 4), 170, '#FFE2C4', 4, (0, 0, 1))
lampe('AREA', (0, 6, 5), 190, '#BFD8F0', 3, (0, 0, 1.4))
decor = set(bpy.data.objects)

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
cam.data.type = 'ORTHO'
scene.collection.objects.link(cam)
scene.camera = cam
decor.add(cam)
scene.render.resolution_x = scene.render.resolution_y = COTE
reglages_rendu(ECHANTILLONS)

LACET, PLONGEE = math.radians(24), math.radians(20)
d = Vector((-math.sin(LACET) * math.cos(PLONGEE), -math.cos(LACET) * math.cos(PLONGEE), math.sin(PLONGEE)))
cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()

for objet in (senegal, relues, avis):
    nom = objet.__name__
    if CHOISIS and nom not in CHOISIS:
        continue
    for o in set(bpy.data.objects) - decor:
        bpy.data.objects.remove(o, do_unlink=True)
    objet()
    bpy.context.view_layer.update()
    # Cadrage : on projette les sommets réels sur l'écran, et on centre.
    droite, haut = cam.matrix_world.to_3x3() @ Vector((1, 0, 0)), cam.matrix_world.to_3x3() @ Vector((0, 1, 0))
    dg = bpy.context.evaluated_depsgraph_get()
    us, vs = [], []
    for o in set(bpy.data.objects) - decor:
        e = o.evaluated_get(dg)
        me = e.to_mesh()
        for v in me.vertices:
            p = o.matrix_world @ v.co
            us.append(p.dot(droite))
            vs.append(p.dot(haut))
        e.to_mesh_clear()
    cu, cv = (min(us) + max(us)) / 2, (min(vs) + max(vs)) / 2
    cam.data.ortho_scale = max(max(us) - min(us), max(vs) - min(vs)) * 1.06
    cam.location = droite * cu + haut * cv + d * 20
    scene.render.filepath = f'{SORTIE}/atout-{nom}.png'
    bpy.ops.render.render(write_still=True)
    print('IMAGE', nom)
print('FINI')
