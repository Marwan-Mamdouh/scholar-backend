from typing import Optional

from pydantic import BaseModel


class Education(BaseModel):
    institution: Optional[str] = None
    faculty: Optional[str] = None
    department: Optional[str] = None
    graduation_year: Optional[int] = None
