#!/usr/bin/env python3
"""
Converts Markdown documents in doc/ to PDF (next to them, the same name with .pdf).

  python3 doc/make_pdf.py                              # all doc/*.md
  python3 doc/make_pdf.py doc/markdown_block_editor.md # given ones

Markdown -> HTML by the Python package markdown (pip install markdown; extensions tables, fenced_code),
HTML -> PDF by headless Google Chrome (google-chrome, or the path in the CHROME environment variable).
The title of a PDF is the first "# " heading of its document.
"""
import datetime, glob, os, subprocess, sys, tempfile

import markdown

CSS = """
@page { size: A4; margin: 18mm 16mm 18mm 16mm; }
body { font-family: "DejaVu Sans", "Liberation Sans", Arial, sans-serif; font-size: 10pt; line-height: 1.45; color: #212529; }
h1 { font-size: 20pt; margin: 0 0 8pt; }
h2 { font-size: 14pt; margin: 18pt 0 6pt; padding-bottom: 3pt; border-bottom: 1px solid #ccc; page-break-after: avoid; }
h3 { font-size: 11.5pt; margin: 12pt 0 4pt; page-break-after: avoid; }
p, li { orphans: 3; widows: 3; }
ul, ol { padding-left: 16pt; }
li { margin-bottom: 3pt; }
code { font-family: "DejaVu Sans Mono", "Liberation Mono", monospace; font-size: 8.5pt; background: #f1f3f5; padding: 0 2px; border-radius: 2px; }
pre { background: #f1f3f5; padding: 6pt 8pt; border-radius: 3px; white-space: pre-wrap; word-break: break-word; page-break-inside: avoid; }
pre code { background: none; padding: 0; }
table { border-collapse: collapse; width: 100%; margin: 6pt 0 10pt; font-size: 9pt; }
th, td { border: 1px solid #ccc; padding: 4pt 6pt; vertical-align: top; text-align: left; }
th { background: #e9ecef; }
th:nth-child(3):last-child { width: 15%; }
tr { page-break-inside: avoid; }
td code { word-break: break-word; }
.generated { color: #6c757d; font-size: 8.5pt; margin-bottom: 14pt; }
"""


def to_html(src_path):
	src = open(src_path, encoding="utf-8").read()
	title = next((line[2:].strip() for line in src.splitlines() if line.startswith("# ")), os.path.basename(src_path))
	body = markdown.markdown(src, extensions=["tables", "fenced_code"])
	generated = '</h1><div class="generated">Generated from ' + os.path.relpath(src_path) + ' on ' + datetime.date.today().isoformat() + '</div>'
	return ('<!doctype html><html lang="en"><head><meta charset="utf-8"><title>' + title + '</title><style>' + CSS
		+ '</style></head><body>' + body.replace('</h1>', generated, 1) + '</body></html>')


def to_pdf(src_path):
	pdf_path = os.path.splitext(src_path)[0] + ".pdf"
	with tempfile.TemporaryDirectory() as tmp:
		html_path = os.path.join(tmp, "doc.html")
		open(html_path, "w", encoding="utf-8").write(to_html(src_path))
		subprocess.run([
			os.environ.get("CHROME", "google-chrome"), "--headless=new", "--disable-gpu", "--no-pdf-header-footer",
			"--user-data-dir=" + os.path.join(tmp, "profile"), "--print-to-pdf=" + os.path.abspath(pdf_path), "file://" + html_path,
		], check=True, timeout=120, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
	print(pdf_path)


if __name__ == "__main__":
	paths = sys.argv[1:] or sorted(glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), "*.md")))
	for path in paths:
		to_pdf(path)
