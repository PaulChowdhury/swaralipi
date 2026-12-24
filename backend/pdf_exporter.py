from fpdf import FPDF


def generate_sargam_pdf(song_title: str, sa_tonic: str, notes: list[str]) -> bytes:
    pdf = FPDF()
    pdf.add_page()

    pdf.set_font("helvetica", style="B", size=18)
    pdf.cell(0, 12, text="SwaraLipi", new_x="LMARGIN", new_y="NEXT", align="C")

    pdf.set_font("helvetica", style="B", size=14)
    pdf.cell(0, 10, text=song_title or "Untitled Song", new_x="LMARGIN", new_y="NEXT", align="C")

    pdf.set_font("helvetica", size=11)
    pdf.cell(
        0,
        8,
        text=f"Tonic (Sa): {sa_tonic}   |   Total Notes: {len(notes)}",
        new_x="LMARGIN",
        new_y="NEXT",
        align="C",
    )
    pdf.ln(6)

    pdf.set_font("courier", style="B", size=12)
    chunk_size = 8
    for i in range(0, len(notes), chunk_size):
        line = "  |  ".join(notes[i : i + chunk_size])
        pdf.cell(0, 10, text=line, new_x="LMARGIN", new_y="NEXT", align="L")

    return bytes(pdf.output())
