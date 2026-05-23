"""Identifiant pivot RNASP — partageable et stable (prototype).

Objectif : donner à chaque aide un identifiant court, lisible et permanent,
façon RNB (Référentiel National des Bâtiments), de la forme :

    fr_aides_XXXXXXXXXXXX C
              └── corps ──┘ └ caractère de contrôle

Propriétés visées
-----------------
- **Stable**   : dérivé de façon *déterministe* d'une clé naturelle stable
                 (ici l'UUID source déjà attribué par le pipeline). Rejouer le
                 calcul redonne exactement le même identifiant.
- **Unique**   : 12 caractères base32 = 60 bits ; collision négligeable même à
                 l'échelle de plusieurs centaines de milliers d'aides.
- **Lisible**  : alphabet base32 « Crockford » sans caractères ambigus
                 (pas de I, L, O, U) → pas de confusion 0/O, 1/I/L à l'oral.
- **Vérifiable**: un caractère de contrôle détecte les fautes de frappe.

⚠️ Prototype : le *minting* définitif (attribution + persistance) devra se faire
côté pipeline/Grist une seule fois, puis l'ID ne doit plus jamais changer —
y compris si la clé source est réorganisée en amont. Voir note en bas de fichier.
"""

from __future__ import annotations

import hashlib

# Base32 « Crockford » : on retire I, L, O, U pour éviter toute ambiguïté visuelle.
ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
PREFIX = "fr_aides_"
BODY_LEN = 12  # 12 caractères base32 = 60 bits


def _check_char(body: str) -> str:
    """Caractère de contrôle : somme pondérée (par position) modulo 32.

    Détecte la plupart des fautes de frappe d'un caractère et les
    transpositions adjacentes les plus courantes.
    """
    total = 0
    for i, ch in enumerate(body):
        total += (i + 1) * ALPHABET.index(ch)
    return ALPHABET[total % 32]


def id_pivot(seed: str) -> str:
    """Calcule l'identifiant pivot à partir d'une clé source stable.

    `seed` doit être une valeur stable et unique par aide (idéalement l'UUID
    déjà attribué dans la colonne `id`). Une graine vide renvoie une chaîne vide.
    """
    seed = (seed or "").strip().lower()
    if not seed:
        return ""

    digest = hashlib.sha256(seed.encode("utf-8")).digest()
    num = int.from_bytes(digest[:8], "big")  # 64 bits

    chars = []
    for _ in range(BODY_LEN):
        chars.append(ALPHABET[num % 32])
        num //= 32
    body = "".join(reversed(chars))

    return PREFIX + body + _check_char(body)


def is_valid(pivot: str) -> bool:
    """Vérifie le préfixe, l'alphabet et le caractère de contrôle."""
    if not pivot.startswith(PREFIX):
        return False
    code = pivot[len(PREFIX):]
    if len(code) != BODY_LEN + 1:
        return False
    body, check = code[:-1], code[-1]
    if any(c not in ALPHABET for c in code):
        return False
    return _check_char(body) == check


if __name__ == "__main__":
    # Démo rapide
    for s in [
        "ffd08b64-be8a-524e-9909-5037087b3a9a",
        "7ce70e6f-6a4c-5ab0-ac82-1f65b6917a1a",
        "",
    ]:
        pid = id_pivot(s)
        print(f"{s or '(vide)':40} -> {pid or '(vide)':28} valide={is_valid(pid) if pid else 'n/a'}")


# ---------------------------------------------------------------------------
# Note « production » (permanence)
# ---------------------------------------------------------------------------
# Cette implémentation est *self-healing* : tant que la graine ne change pas,
# l'ID est reproductible. Pour garantir la permanence même si la clé source est
# un jour réorganisée, le pivot doit être figé une fois pour toutes :
#   - soit côté pipeline (colonne `id_pivot` calculée puis upsertée comme les
#     autres champs, jamais recalculée si déjà présente) ;
#   - soit côté Grist via une formule *déclenchée à la création* (trigger
#     formula « Apply to new records ») qui écrit la valeur dans une colonne de
#     données — voir la formule dans le message d'accompagnement.
