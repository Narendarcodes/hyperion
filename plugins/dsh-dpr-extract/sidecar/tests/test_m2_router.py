from fixtures import make_pdf
from hyperion_extract.router import route
from hyperion_extract.textlayer import check_health, load_pdf_page


def test_routes(tmp_path):
    pdf = make_pdf(tmp_path / "s.pdf")
    got = []
    for i in range(4):
        layer, img, ocr, cover = load_pdf_page(pdf, i, 100)
        check_health(layer, img, ocr, cover)
        got.append(route(layer))
    assert got[1].page_class in ("pavement", "formula")
    assert got[2].page_class == "tcs_drawing" and got[2].always_review
    assert got[3].page_class == "scanned" and got[3].primary == "rapidocr"
    assert any("hidden_text" in e for e in got[1].escalations)
