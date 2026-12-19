import pytest
from pydantic import ValidationError

from app.ai.schema import response_schema
from app.schemas.cv import CVProfile
from app.services.cv_service import _normalize_profile


def test_empty_profile_valid():
    profile = CVProfile.model_validate({})
    assert profile.education == []
    assert profile.skills == []
    assert profile.personal_information.full_name is None
    assert profile.online_profiles == []


def test_full_sample_profile_valid():
    from tests.conftest import SAMPLE_PROFILE

    profile = CVProfile.model_validate(SAMPLE_PROFILE)
    assert profile.education[0].institution == "Zagazig University"
    assert profile.work_experience[0].position == "Machine Learning Engineer"
    assert profile.online_profiles[0] == "https://www.linkedin.com/in/example"


def test_malformed_output_rejected():
    with pytest.raises(ValidationError):
        CVProfile.model_validate({"education": "I studied at MIT"})
    with pytest.raises(ValidationError):
        CVProfile.model_validate({"skills": [{"name": 123}]})
    with pytest.raises(ValidationError):
        CVProfile.model_validate({"education": [{"graduation_year": "twenty twenty five"}]})


def test_response_schema_only_requests_frontend_autofill_fields():
    schema = response_schema()
    assert set(schema["properties"]) == {
        "personal_information",
        "education",
        "work_experience",
        "internships",
        "research_experience",
        "skills",
        "online_profiles",
    }
    education = schema["$defs"]["Education"]["properties"]
    assert set(education) == {"institution", "faculty", "department", "graduation_year"}
    experience = schema["$defs"]["ExperienceEntry"]["properties"]
    assert set(experience) == {
        "position", "company", "institution", "start_date", "end_date", "description",
    }
    assert set(schema["$defs"]["Skill"]["properties"]) == {"name"}
    personal = schema["$defs"]["PersonalInformation"]["properties"]
    assert set(personal) == {"full_name", "location"}
    assert set(schema["$defs"]["Location"]["properties"]) == {"city", "state", "country"}


def test_multiple_records_preserved():
    profile = CVProfile.model_validate(
        {
            "education": [{"institution": "A"}, {"institution": "B"}, {"institution": "C"}],
            "work_experience": [{"company": "X"}, {"company": "Y"}],
        }
    )
    assert len(profile.education) == 3
    assert len(profile.work_experience) == 2


def test_skill_dedup_and_canonicalization():
    from tests.conftest import SAMPLE_PROFILE

    profile = _normalize_profile(CVProfile.model_validate(SAMPLE_PROFILE))
    names = [s.name for s in profile.skills]
    assert names == ["Python", "Verilog"]
