from pipeline.source_urls import check_url_status, classify_http_status, make_http_session, patch_link_check


def test_classify_dead_codes():
    assert classify_http_status(404) == "lien_mort"
    assert classify_http_status(410) == "lien_mort"


def test_classify_waf_as_incertain():
    assert classify_http_status(403) == "incertain"


def test_patch_clears_dead_alert_when_ok():
    row = {
        "source_statut": "lien_mort",
        "source_alerte": "lien_mort",
    }
    patch = patch_link_check(row, "ok")
    assert patch
    assert patch["source_statut"] == "actif"
    assert patch.get("source_alerte") == ""


def test_travail_emploi_not_dead_with_browser_ua():
    url = "https://travail-emploi.gouv.fr/laide-aux-employeurs-qui-recrutent-en-apprentissage"
    assert check_url_status(url, make_http_session()) == "ok"


if __name__ == "__main__":
    test_classify_dead_codes()
    test_classify_waf_as_incertain()
    test_patch_clears_dead_alert_when_ok()
    test_travail_emploi_not_dead_with_browser_ua()
    print("ok")
