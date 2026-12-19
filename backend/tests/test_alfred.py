import io
import zipfile

DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


def _xlsx(rows: list[list[str]]) -> bytes:
    """Smallest valid .xlsx with one tab of inline strings."""
    def cell(r, c, v):
        return f'<c r="{chr(65 + c)}{r}" t="inlineStr"><is><t>{v}</t></is></c>'
    body = "".join(f'<row r="{r}">' + "".join(cell(r, c, v) for c, v in enumerate(row)) + "</row>"
                   for r, row in enumerate(rows, 1))
    ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'
    rel = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("xl/workbook.xml", f'<workbook {ns} {rel}><sheets><sheet name="Routine" sheetId="1" '
                                      f'r:id="rId1"/></sheets></workbook>')
        z.writestr("xl/_rels/workbook.xml.rels",
                   '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                   '<Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>')
        z.writestr("xl/worksheets/sheet1.xml", f"<worksheet {ns}><sheetData>{body}</sheetData></worksheet>")
    return buf.getvalue()


def test_playbook_upload_and_today(client, alice, bob):
    assert client.get("/api/alfred/playbook", headers=alice).json() is None
    assert client.post("/api/alfred/today", headers=alice).status_code == 404

    data = _xlsx([["My week"], ["Time", *DAYS], ["00:00 – 23:59", *(f"Deep work {d}" for d in DAYS)],
                  ["23:59 onwards", *(["Free"] * 7)]])
    r = client.put("/api/alfred/playbook?filename=week.xlsx", headers=alice, content=data)
    assert r.status_code == 200, r.text
    assert r.json()["tabs"] == [{"name": "Routine", "rows": 4}] and len(r.json()["routine_days"]) == 7

    r = client.post("/api/alfred/today", headers=alice)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["source"] == "rules" and len(body["items"]) == 1  # "Free" is slack, not a block
    item = body["items"][0]
    assert item["title"] == f"Deep work {body['day'][:3]}" and item["fixed_time"] == "00:00"
    assert item["duration_min"] == 1439 and body["note"]

    # Items feed straight into the existing proposer.
    assert client.post("/api/planning/propose", headers=alice, json={"items": body["items"]}).status_code == 200

    # Per-user: bob sees nothing, and alice can delete hers.
    assert client.get("/api/alfred/playbook", headers=bob).json() is None
    assert client.delete("/api/alfred/playbook", headers=alice).status_code == 204
    assert client.get("/api/alfred/playbook", headers=alice).json() is None


def test_playbook_rejects_non_xlsx(client, alice):
    assert client.put("/api/alfred/playbook?filename=a.csv", headers=alice, content=b"x").status_code == 400
    r = client.put("/api/alfred/playbook?filename=a.xlsx", headers=alice, content=b"not a zip")
    assert r.status_code == 400 and "xlsx" in r.json()["detail"]
