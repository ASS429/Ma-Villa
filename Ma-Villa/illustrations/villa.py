# Scène 3D de l'accueil : une villa au bord de l'eau, à quatre heures du jour.
#
#   blender --background --python villa.py -- <dossier_sortie> [largeur] [echantillons] [moments]
#
# Produit villa-matin.png, villa-midi.png, villa-soir.png, villa-nuit.png : même
# cadrage, fond transparent. Le ciel n'est pas dans l'image : la page le peint en
# CSS, pour qu'il change au défilement pendant que les images se fondent l'une
# dans l'autre. Caméra orthographique : rien ne bouge d'une image à l'autre.
import bpy, math, random, sys
from pathlib import Path
from mathutils import Vector, Matrix

sys.path.insert(0, str(Path(__file__).parent))
from atelier import *  # noqa: E402,F403

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['.']
SORTIE = args[0]
LARGEUR = int(args[1]) if len(args) > 1 else 1200
ECHANTILLONS = int(args[2]) if len(args) > 2 else 40
MOMENTS = (args[3] if len(args) > 3 else 'matin,midi,soir,nuit').split(',')
random.seed(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ─── Matières qui s'allument le soir ───
ALLUMEES = []   # (nœud, intensité le soir, intensité la nuit)


def lumineuse(base, lueur, rugosite, soir, nuit):
    m = bpy.data.materials.new('lum' + base)
    m.use_nodes = True
    n = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
    n.inputs['Base Color'].default_value = hexa(base)
    n.inputs['Roughness'].default_value = rugosite
    n.inputs['Emission Color'].default_value = hexa(lueur)
    n.inputs['Emission Strength'].default_value = 0
    ALLUMEES.append((n, soir, nuit))
    return m


VITRE = lumineuse('#2C4650', '#FFC27A', .08, .9, 3.2)
EAU = lumineuse(PISCINE, '#46E0EE', .04, .0, 1.6)
GLOBE = lumineuse('#F6E7C8', '#FFD08A', .4, 5, 14)
AMPOULE = lumineuse('#F6E7C8', '#FFC874', .4, 3, 11)


def rayures(nom, couleurs):
    """Coque peinte en bandes horizontales, comme une pirogue de Mbour."""
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    t = m.node_tree
    n = next(x for x in t.nodes if x.type == 'BSDF_PRINCIPLED')
    n.inputs['Roughness'].default_value = .45
    coord = t.nodes.new('ShaderNodeTexCoord')
    sep = t.nodes.new('ShaderNodeSeparateXYZ')
    plage = t.nodes.new('ShaderNodeMapRange')
    plage.inputs['From Min'].default_value, plage.inputs['From Max'].default_value = -1, 1
    rampe = t.nodes.new('ShaderNodeValToRGB')
    rampe.color_ramp.interpolation = 'CONSTANT'
    el = rampe.color_ramp.elements
    while len(el) < len(couleurs):
        el.new(0)
    for i, (pos, c) in enumerate(couleurs):
        el[i].position, el[i].color = pos, hexa(c)
    t.links.new(coord.outputs['Object'], sep.inputs[0])
    t.links.new(sep.outputs['Z'], plage.inputs['Value'])
    t.links.new(plage.outputs['Result'], rampe.inputs['Fac'])
    t.links.new(rampe.outputs['Color'], n.inputs['Base Color'])
    return m


def segment(a, b, r, mat, r2=None, cotes=16):
    a, b = Vector(a), Vector(b)
    v = b - a
    o = cylindre(r, v.length, (a + b) / 2, mat, 0, (0, 0, 0), cotes, r2)
    o.rotation_euler = v.to_track_quat('Z', 'Y').to_euler()
    return o


# ─── Socle : terre, sable, mer ───
dalle((9.4, 6.6, .5), (0, .4, -.25), matiere(TERRE_SOMBRE, .75), .8, .08)
dalle((9.4, 1.45, .44), (0, -3.22, -.175), matiere(OCEAN, .2), .6, .06)   # rayon < moitié de la profondeur, sinon la forme se replie
for x, lg in ((-3.2, 1.4), (-.9, 1.9), (1.6, 1.2), (3.5, .9)):
    sphere(1, (x, -2.9, .05), matiere(BLANC, .6), (lg / 2, .09, .025))
dalle((9.0, 1.35, .06), (0, -2.175, .03), matiere(SABLE, .95), .5, .025)
dalle((9.0, 5.0, .06), (0, 1.0, .03), matiere(DALLAGE, .9), .55, .025)
VERT_JARDIN = matiere('#6FA552', .9)
dalle((1.7, 1.3, .05), (3.45, -.75, .085), VERT_JARDIN, .5, .02)
dalle((1.5, 1.4, .05), (-3.9, 2.75, .085), VERT_JARDIN, .5, .02)

# ─── Piscine : margelle blanche, eau qui s'éclaire la nuit ───
PX0, PX1, PY0, PY1 = -3.85, -.55, -1.2, .35
margelle = matiere(BLANC, .7)
e = .18
boite((PX1 - PX0, e, .14), ((PX0 + PX1) / 2, PY0 + e / 2, .13), margelle, .03)
boite((PX1 - PX0, e, .14), ((PX0 + PX1) / 2, PY1 - e / 2, .13), margelle, .03)
boite((e, PY1 - PY0, .14), (PX0 + e / 2, (PY0 + PY1) / 2, .13), margelle, .03)
boite((e, PY1 - PY0, .14), (PX1 - e / 2, (PY0 + PY1) / 2, .13), margelle, .03)
boite((PX1 - PX0 - 2 * e, PY1 - PY0 - 2 * e, .08), ((PX0 + PX1) / 2, (PY0 + PY1) / 2, .13), EAU, 0)

# ─── Transats et parasol ───
for x in (-.05, .72):
    y = -.55
    boite((.56, 1.55, .1), (x, y, .2), matiere(BOIS_CLAIR, .55), .03)
    for dx in (-.22, .22):
        for dy in (-.65, .65):
            boite((.05, .05, .15), (x + dx, y + dy, .1), matiere(BOIS, .6), .01)
    coussin((.5, 1.0, .08), (x, y - .2, .29), matiere(BLANC, .8))
    coussin((.5, .5, .08), (x, y + .5, .44), matiere(BLANC, .8), (math.radians(-38), 0, 0))
cylindre(.03, 1.9, (.33, -.45, 1.01), matiere(BOIS, .6), 0)
cylindre(.85, .32, (.33, -.45, 1.95), matiere(OR, .7), .02, (0, 0, 0), 10, .04)

# ─── La villa : deux volumes blancs, toits plats ───
chaux = matiere(CHAUX, .85)
boite((4.8, 2.6, 2.4), (-.8, 2.15, 1.26), chaux, .04)                 # rez-de-chaussée
boite((2.8, 1.9, 2.2), (.2, 2.5, 3.56), chaux, .04)                   # étage
boite((3.1, 2.2, .14), (.2, 2.45, 4.72), chaux, .03)                  # toit débordant
boite((5.0, .75, .1), (-.8, .5, 2.48), chaux, .02)                    # auvent sur les baies
boite((2.0, .1, .36), (-2.2, .9, 2.64), chaux, .02)                   # garde-corps de la terrasse
boite((.1, 2.6, .36), (-3.15, 2.15, 2.64), chaux, .02)
bande = matiere(TERRE, .7)
boite((4.82, .02, .12), (-.8, .84, .14), bande, 0)                     # soubassement en terre cuite
# baies vitrées (s'allument le soir)
cadre = matiere('#3A2E26', .45, .4)
for cx in (-2.0, .3):
    boite((1.8, .05, 1.95), (cx, .82, 1.1), VITRE, .01)
    boite((.05, .07, 1.95), (cx, .8, 1.1), cadre, 0)
boite((2.2, .05, 1.45), (.3, 1.53, 3.5), VITRE, .01)
boite((.05, .07, 1.45), (.3, 1.51, 3.5), cadre, 0)
boite((.05, .95, 1.0), (-3.22, 2.0, 1.45), VITRE, .01)
boite((.05, .8, 1.0), (-1.22, 2.3, 3.6), VITRE, .01)
boite((.55, .06, 2.0), (-.85, .82, 1.06), matiere(BOIS, .55), .02)    # porte en bois

# ─── Claustra : le mur ajouré des maisons de Dakar ───
CX0, CX1, CZ1, CY = 1.75, 3.35, 2.15, 1.25
claustra = matiere(TERRE, .65)
boite((CX1 - CX0 + .12, .16, .1), ((CX0 + CX1) / 2, CY, CZ1), claustra, .02)
boite((CX1 - CX0 + .12, .16, .1), ((CX0 + CX1) / 2, CY, .11), claustra, .02)
pas = .2
nx = round((CX1 - CX0) / pas)
nz = round((CZ1 - .16) / pas)
for i in range(nx + 1):
    boite((.035, .14, CZ1 - .16), (CX0 + i * pas, CY, (CZ1 + .16) / 2), claustra, 0)
for k in range(1, nz):
    boite((CX1 - CX0, .14, .035), ((CX0 + CX1) / 2, CY, .16 + k * pas), claustra, 0)
for i in range(nx):
    for k in range(nz):
        boite((.075, .15, .075), (CX0 + (i + .5) * pas, CY, .16 + (k + .5) * pas), claustra, .01, (0, math.radians(45), 0))

# ─── Pergola et guirlande sur la terrasse ───
bois = matiere(BOIS, .6)
coins = [(-3.05, 1.0), (-1.35, 1.0), (-3.05, 3.3), (-1.35, 3.3)]
for x, y in coins:
    cylindre(.05, 1.4, (x, y, 3.16), bois, .01)
for i in range(9):
    boite((1.95, .07, .07), (-2.2, 1.0 + i * .2875, 3.9), bois, .01)
for y in (1.0, 3.3):
    boite((1.95, .09, .12), (-2.2, y, 3.82), bois, .01)
for i in range(11):
    t = i / 10
    sphere(.045, (-3.05 + 1.7 * t, .98, 3.72 - .22 * math.sin(math.pi * t)), AMPOULE)

# ─── Bougainvilliers : cascades magenta sur le blanc ───
fleur, feuille = matiere(BOUGAIN, .7), matiere('#2F6B3B', .8)


def touffe(centre, rayon, n, descente=0.0):
    cx, cy, cz = centre
    for _ in range(n):
        a = random.uniform(0, math.tau)
        r = rayon * math.sqrt(random.random())
        z = cz - random.random() * descente
        mat = fleur if random.random() < .72 else feuille
        sphere(random.uniform(.06, .11), (cx + r * math.cos(a), cy + r * .5 * math.sin(a), z + random.uniform(-.12, .12)), mat)


touffe((-2.8, .82, 2.55), .5, 90, 1.3)
touffe((-1.75, .85, 2.6), .3, 30, .6)
touffe((-3.3, 1.5, 3.0), .3, 30, .4)
touffe((1.65, 1.15, 2.25), .3, 40, 1.2)

# ─── Cocotiers ───
tronc, palme = matiere('#8C6A4A', .85), matiere(PALME, .7)


def cocotier(x, y, h, penche, azimut, n=12):
    d = Vector((math.cos(azimut), math.sin(azimut), 0))
    points = [Vector((x, y, .06)) + d * (penche * (i / 8) ** 2) + Vector((0, 0, h * i / 8)) for i in range(9)]
    for i in range(8):
        segment(points[i], points[i + 1], .15 - .007 * i, tronc, .14 - .007 * i, 14)
    haut = points[-1]
    for k in range(3):
        a = k * math.tau / 3
        sphere(.1, haut + Vector((.13 * math.cos(a), .13 * math.sin(a), -.12)), matiere('#5A4026', .6))
    # Palmes en plume : une nervure qui monte puis retombe, des folioles de part
    # et d'autre. Une feuille pleine se lisait comme un parapluie fermé.
    for k in range(n):
        a = k * math.tau / n + random.uniform(-.15, .15)
        lg, montee = random.uniform(1.5, 1.9), random.uniform(.35, .7)
        dehors = Vector((math.cos(a), math.sin(a), 0))
        cote = Vector((-math.sin(a), math.cos(a), 0))
        arc = [haut + dehors * (lg * t) + Vector((0, 0, montee * t - (montee + .95) * t * t)) for t in (i / 10 for i in range(11))]
        for i in range(10):
            segment(arc[i], arc[i + 1], .022, palme, .014, 6)
        for i in range(2, 11):
            t = i / 10
            tangente = (arc[min(i, 9) + 1 if i < 10 else 10] - arc[i - 1]).normalized()
            for sgn in (-1, 1):
                v = (tangente * .5 + cote * sgn - Vector((0, 0, .45))).normalized()
                o = bpy.data.objects.new('foliole', FOLIOLE)
                o.location = arc[i] + v * (.24 * (1.15 - t * .55))
                o.scale = (.27 * (1.15 - t * .55), 1, 1)
                o.rotation_euler = v.to_track_quat('X', 'Z').to_euler()
                scene.collection.objects.link(o)


bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=10, ring_count=6)
_f = bpy.context.object
_f.data.transform(Matrix.Diagonal((1, .06, .012, 1)))
FOLIOLE = _f.data
FOLIOLE.materials.append(palme)
for p in FOLIOLE.polygons:
    p.use_smooth = True
bpy.data.objects.remove(_f)

cocotier(3.7, -.6, 3.5, .9, math.radians(-50))
cocotier(4.1, .6, 4.3, .8, math.radians(-5))
cocotier(-4.05, -1.9, 3.2, 1.0, math.radians(30))

# ─── Baobab ───
ecorce = matiere(ECORCE, .9)
cylindre(.58, 2.1, (-3.95, 2.75, 1.1), ecorce, .05, (0, 0, 0), 28, .4)
sommet = Vector((-3.95, 2.75, 2.1))
for a, el, lg in ((0, 40, .95), (1.3, 55, .8), (2.5, 35, 1.0), (3.8, 50, .85), (5.0, 30, .9)):
    v = Vector((math.cos(a) * math.cos(math.radians(el)), math.sin(a) * math.cos(math.radians(el)), math.sin(math.radians(el))))
    bout = sommet + v * lg
    segment(sommet, bout, .17, ecorce, .07, 12)
    for _ in range(3):
        sphere(random.uniform(.14, .22), bout + Vector((random.uniform(-.15, .15), random.uniform(-.15, .15), random.uniform(0, .15))), matiere('#557F3E', .8))

# ─── Pirogue peinte sur la plage ───
coque = rayures('pirogue', [(0, '#1F5FA8'), (.42, '#F2C230'), (.55, '#D7262E'), (.68, '#2E8B47'), (.82, '#F7F1E3')])
bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=40, ring_count=20)
o = bpy.context.object
o.data.transform(Matrix.Diagonal((1.45, .3, .28, 1)))
o.location = (1.9, -2.2, .2)
o.rotation_euler = (0, 0, math.radians(14))
pli = o.modifiers.new('pli', 'SIMPLE_DEFORM')
pli.deform_method, pli.deform_axis, pli.angle = 'BEND', 'Y', math.radians(55)
finir(o, coque)
for s in (-1, 1):
    v = Vector((math.cos(math.radians(14)), math.sin(math.radians(14)), 0)) * s
    segment(Vector((1.9, -2.2, .42)) + v * 1.32, Vector((1.9, -2.2, .82)) + v * 1.62, .035, matiere('#D7262E', .5), .01, 10)

# ─── Lanternes de jardin et pas japonais ───
for x, y in ((-.2, -1.5), (2.4, .2), (-4.1, .8), (1.0, 3.6)):
    cylindre(.03, .55, (x, y, .34), matiere('#3A2E26', .5), 0)
    sphere(.09, (x, y, .68), GLOBE)
for i, (x, y) in enumerate(((.9, -1.95), (.6, -1.55), (.25, -1.3), (-.15, -1.05))):
    cylindre(.2, .03, (x, y, .07), matiere('#D8CBB5', .9), .01)

# ─── Caméra ───
LACET, PLONGEE = math.radians(35), math.radians(30)
cible = Vector((0, .15, 1.75))
d = Vector((-math.sin(LACET) * math.cos(PLONGEE), -math.cos(LACET) * math.cos(PLONGEE), math.sin(PLONGEE)))
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 13.2
cam.location = cible + d * 30
cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
scene.collection.objects.link(cam)
scene.camera = cam

r = scene.render
r.resolution_x, r.resolution_y, r.resolution_percentage = LARGEUR, round(LARGEUR * .8), 100
reglages_rendu(ECHANTILLONS)

# ─── Les quatre heures ───
soleil_d = bpy.data.lights.new('soleil', 'SUN')
soleil = bpy.data.objects.new('soleil', soleil_d)
scene.collection.objects.link(soleil)
scene.world = bpy.data.worlds.new('ciel')
scene.world.use_nodes = True
fond = next(x for x in scene.world.node_tree.nodes if x.type == 'BACKGROUND')

#          azimut, hauteur, couleur du soleil, force, ciel, force du ciel, lumières, exposition
HEURES = {
    'matin': (205, 24, '#FFE0B2', 3.6, '#BFD8F0', .7, 0, .3),
    'midi':  (240, 66, '#FFF6E6', 4.6, '#CFE5FA', .85, 0, .2),
    'soir':  (20, 9, '#FF9152', 3.4, '#8C86C4', .6, 1, .35),
    'nuit':  (300, 42, '#9FB6FF', .45, '#22305A', .32, 2, .75),
}

for moment in MOMENTS:
    az, haut, couleur, force, ciel, force_ciel, allume, expo = HEURES[moment]
    az, haut = math.radians(az), math.radians(haut)
    vers_soleil = Vector((math.cos(haut) * math.cos(az), math.cos(haut) * math.sin(az), math.sin(haut)))
    soleil.rotation_euler = (-vers_soleil).to_track_quat('-Z', 'Y').to_euler()
    soleil_d.color, soleil_d.energy, soleil_d.angle = hexa(couleur)[:3], force, math.radians(4)
    fond.inputs['Color'].default_value = hexa(ciel)
    fond.inputs['Strength'].default_value = force_ciel
    for n, soir, nuit in ALLUMEES:
        n.inputs['Emission Strength'].default_value = (0, soir, nuit)[allume]
    scene.view_settings.exposure = expo
    r.filepath = f'{SORTIE}/villa-{moment}.png'
    bpy.ops.render.render(write_still=True)
    print('RENDU', moment)
print('FINI')
