from typing import Optional

from pydantic import BaseModel


class ExperienceEntry(BaseModel):
    position: Optional[str] = None
    company: Optional[str] = None
    institution: Optional[str] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    description: Optional[str] = None
