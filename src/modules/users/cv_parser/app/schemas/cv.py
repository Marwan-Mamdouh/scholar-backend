from typing import List, Optional

from pydantic import BaseModel, Field

from app.schemas.common import Location, Skill
from app.schemas.education import Education
from app.schemas.experience import ExperienceEntry


class PersonalInformation(BaseModel):
    full_name: Optional[str] = None
    location: Location = Field(default_factory=Location)


class CVProfile(BaseModel):
    personal_information: PersonalInformation = Field(default_factory=PersonalInformation)
    education: List[Education] = []
    work_experience: List[ExperienceEntry] = []
    internships: List[ExperienceEntry] = []
    research_experience: List[ExperienceEntry] = []
    skills: List[Skill] = []
    online_profiles: List[str] = Field(default_factory=list)
