# Dessine le logo de Sillon : un disque coupé en deux dont les moitiés, décalées, forment un S.
# Utilisation : python3 outils/dessiner-icones.py (demande le paquet cairosvg).

import cairosvg

VERT = "#10382e"
ROSE = "#f8d8d4"
JAUNE = "#ffc72e"


def chemin_du_sillon(centre_x, centre_y, unite, ecart, rayon, longueur):
    """Un sillon : un trait droit, un demi-cercle à gauche, un demi-cercle à droite, un trait droit."""
    r1 = rayon * unite
    r2 = 2 * ecart * unite - r1
    haut = centre_y - ecart * unite
    bas = centre_y + ecart * unite
    morceaux = []
    morceaux.append("M%.2f %.2f" % (centre_x + longueur * unite, haut - r1))
    morceaux.append("H%.2f" % centre_x)
    morceaux.append("A%.2f %.2f 0 0 0 %.2f %.2f" % (r1, r1, centre_x, haut + r1))
    morceaux.append("A%.2f %.2f 0 0 1 %.2f %.2f" % (r2, r2, centre_x, bas + r2))
    morceaux.append("H%.2f" % (centre_x - longueur * unite))
    return "".join(morceaux)


def lettre(centre, unite, rayons, epaisseur, couleurs):
    traits = []
    for i in range(len(rayons)):
        chemin = chemin_du_sillon(centre, centre, unite, 3, rayons[i], 5)
        traits.append('<path d="%s" fill="none" stroke="%s" stroke-width="%.2f"/>' % (chemin, couleurs[i], epaisseur * unite))
    return "".join(traits)


def icone(cote, unite, arrondi, detaillee):
    if detaillee:
        dessin = lettre(cote / 2, unite, [1, 2, 3, 4, 5], 0.58, [ROSE, ROSE, JAUNE, ROSE, ROSE])
    else:
        dessin = lettre(cote / 2, unite, [1, 3, 5], 1.05, [ROSE, JAUNE, ROSE])
    fond = '<rect width="%d" height="%d" rx="%d" fill="%s"/>' % (cote, cote, arrondi, VERT)
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d">%s%s</svg>' % (cote, cote, fond, dessin)


with open("icones/icone.svg", "w") as fichier:
    fichier.write(icone(64, 3.1, 14, False))

grande = icone(512, 25, 0, True)
masque = icone(512, 21, 0, True)
cairosvg.svg2png(bytestring=grande.encode(), write_to="icones/icone-180.png", output_width=180, output_height=180)
cairosvg.svg2png(bytestring=grande.encode(), write_to="icones/icone-192.png", output_width=192, output_height=192)
cairosvg.svg2png(bytestring=grande.encode(), write_to="icones/icone-512.png", output_width=512, output_height=512)
cairosvg.svg2png(bytestring=masque.encode(), write_to="icones/icone-masque-512.png", output_width=512, output_height=512)

# Version pour la page : trois sillons, colorés par le style.
print("Chemins pour index.html (viewBox 0 0 40 60) :")
for rayon in [1, 3, 5]:
    print(chemin_du_sillon(20, 30, 3.4, 3, rayon, 5))
