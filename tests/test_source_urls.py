from pipeline.source_urls import classify_http_status, patch_link_check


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


if __name__ == "__main__":
    test_classify_dead_codes()
    test_classify_waf_as_incertain()
    test_patch_clears_dead_alert_when_ok()
    print("ok")
