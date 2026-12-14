"""Export actual PPTX text, tables and speaker notes using Python's standard library."""

from pathlib import Path
from zipfile import ZipFile
import html
import posixpath
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parent.parent
DECK = ROOT / "output/LLM_workplace_Agrav_v4.pptx"
NS = {
    "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
    "p": "http://schemas.openxmlformats.org/presentationml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
}


def paragraphs(element):
    result = []
    for para in element.findall(".//a:p", NS):
        value = "".join(
            "\n" if node.tag == f"{{{NS['a']}}}br" else (node.text or "")
            for node in para.iter()
            if node.tag in (f"{{{NS['a']}}}t", f"{{{NS['a']}}}br")
        ).strip()
        if value:
            result.append(value)
    return result


def markdown(value):
    return html.escape(value, quote=False).replace("|", "\\|").replace("\n", "<br>")


def relationships(archive, part):
    directory, name = posixpath.split(part)
    rel_path = posixpath.join(directory, "_rels", name + ".rels")
    if rel_path not in archive.namelist():
        return {}
    return {
        rel.attrib["Id"]: (
            rel.attrib["Type"],
            posixpath.normpath(posixpath.join(directory, rel.attrib["Target"])).lstrip("/"),
        )
        for rel in ET.fromstring(archive.read(rel_path))
        if rel.attrib.get("TargetMode") != "External"
    }


def export():
    lines = [
        "# Текст презентации",
        "",
        "Извлечено из [итогового PPTX](output/LLM_workplace_Agrav_v4.pptx) скриптом "
        "`src/export_slides.py`. Порядок соответствует презентации. "
        "Таблицы сохранены как таблицы; расположение объектов смотрите в превью. "
        "Общие элементы мастер-слайда (колонтитул и номер) здесь не повторяются.",
        "",
    ]
    with ZipFile(DECK) as archive:
        presentation = ET.fromstring(archive.read("ppt/presentation.xml"))
        rels = relationships(archive, "ppt/presentation.xml")
        slide_ids = presentation.findall("p:sldIdLst/p:sldId", NS)
        for number, slide_id in enumerate(slide_ids, 1):
            _, part = rels[slide_id.attrib[f"{{{NS['r']}}}id"]]
            slide = ET.fromstring(archive.read(part))
            first_text = paragraphs(slide)[0].replace("\n", " ")
            lines += [f"## {number:02d}. {markdown(first_text)}", "",
                      f"![Слайд {number}](previews/slide-{number:02d}.png)", "",
                      "### Текст на слайде", ""]
            for element in slide.find("p:cSld/p:spTree", NS):
                table = element.find(".//a:tbl", NS)
                if table is not None:
                    rows = [["<br>".join(markdown(t) for t in paragraphs(cell))
                             for cell in row.findall("a:tc", NS)]
                            for row in table.findall("a:tr", NS)]
                    if rows:
                        lines += ["| " + " | ".join(rows[0]) + " |",
                                  "| " + " | ".join("---" for _ in rows[0]) + " |"]
                        lines += ["| " + " | ".join(row) + " |" for row in rows[1:]]
                        lines.append("")
                else:
                    lines += ["- " + markdown(t) for t in paragraphs(element)]
                    if paragraphs(element):
                        lines.append("")
            note_parts = [target for kind, target in relationships(archive, part).values()
                          if kind.endswith("/notesSlide")]
            if note_parts:
                notes = ET.fromstring(archive.read(note_parts[0]))
                lines += ["### Заметки докладчика", ""]
                for shape in notes.findall(".//p:sp", NS):
                    placeholder = shape.find("p:nvSpPr/p:nvPr/p:ph", NS)
                    if placeholder is None or placeholder.attrib.get("type") != "body":
                        continue
                    for value in paragraphs(shape):
                        if value == "Notes":
                            continue
                        if value == "Sources":
                            lines += ["", "**Источники:**", ""]
                        elif value.startswith("docs/"):
                            lines.append(f"- [{markdown(value)}]({value})")
                        else:
                            lines.append("- " + markdown(value))
                lines.append("")
    (ROOT / "SLIDES.md").write_text("\n".join(lines).rstrip() + "\n", encoding="utf-8")
    print(f"SLIDES.md: {len(slide_ids)} slides exported")


if __name__ == "__main__":
    export()
