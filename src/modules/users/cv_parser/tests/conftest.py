import io
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.schemas.cv import CVProfile  # noqa: E402

SAMPLE_PROFILE = {
    "personal_information": {
        "full_name": "Example Candidate",
        "location": {"city": None, "state": None, "country": "Egypt"},
    },
    "education": [
        {
            "institution": "Zagazig University",
            "faculty": "Faculty of Engineering",
            "department": "Electronics and Communications Engineering",
            "graduation_year": 2025,
        }
    ],
    "work_experience": [
        {
            "position": "Machine Learning Engineer",
            "company": "Example Company",
            "start_date": "2026-01",
            "end_date": None,
            "description": "Built ML systems.",
        }
    ],
    "internships": [
        {
            "position": "Design Intern",
            "company": "Scholar",
            "start_date": "2025-06",
            "end_date": "2025-08",
            "description": "Worked on RTL design.",
        }
    ],
    "research_experience": [
        {
            "position": "Research Assistant",
            "institution": "Zagazig University",
            "start_date": "2024-01",
            "end_date": "2025-05",
            "description": "Researched FPGA accelerators.",
        }
    ],
    "skills": [
        {"name": "Python"},
        {"name": "python3"},
        {"name": "Verilog"},
    ],
    "online_profiles": [
        "https://www.linkedin.com/in/example",
        "https://github.com/example",
    ],
}


class MockCVParser:
    def __init__(self, profile=None, fail_with=None):
        self.profile = profile if profile is not None else SAMPLE_PROFILE
        self.fail_with = fail_with
        self.calls = 0

    async def parse(self, document_text: str):
        self.calls += 1
        return dict(self.profile)

    async def parse_and_validate(self, document_text: str):
        self.calls += 1
        if self.fail_with:
            raise self.fail_with
        return CVProfile.model_validate(self.profile)


def make_pdf_bytes(text: str = "Example Candidate\nEducation\nZagazig University\nGPA: 3.81/4.00") -> bytes:
    from reportlab.pdfgen import canvas

    buf = io.BytesIO()
    c = canvas.Canvas(buf)
    c.drawString(72, 720, text)
    c.showPage()
    c.save()
    return buf.getvalue()


def make_docx_bytes(text: str = "Example Candidate\nSkills: Python, Verilog") -> bytes:
    import docx as docx_lib

    buf = io.BytesIO()
    d = docx_lib.Document()
    for line in text.splitlines():
        d.add_paragraph(line)
    d.save(buf)
    return buf.getvalue()


@pytest.fixture
def pdf_bytes():
    return make_pdf_bytes()


@pytest.fixture
def docx_bytes():
    return make_docx_bytes()
