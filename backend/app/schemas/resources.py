from __future__ import annotations

from datetime import date

from pydantic import BaseModel, ConfigDict, Field


class EmployeeRecord(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    employee_id: str = Field(min_length=1, max_length=80)
    employee_name: str = Field(min_length=1, max_length=200)
    job_role: str = Field(min_length=1, max_length=120)
    department: str = Field(min_length=1, max_length=120)
    skills: str = Field(min_length=1, max_length=1000)
    assigned_area: str = Field(min_length=1, max_length=120)
    shift: str = Field(min_length=1, max_length=80)
    shift_time: str = Field(min_length=1, max_length=80)
    availability_status: str = Field(min_length=1, max_length=80)
    experience_years: int = Field(ge=0, le=80)
    joining_date: date


class MachineRecord(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    machine_id: str = Field(min_length=1, max_length=80)
    machine_code: str = Field(min_length=1, max_length=120)
    machine_type: str = Field(min_length=1, max_length=160)
    department: str = Field(min_length=1, max_length=120)
    assigned_area: str = Field(min_length=1, max_length=120)
    machine_status: str = Field(min_length=1, max_length=80)
    rated_capacity_units_per_shift: int = Field(ge=0)
    actual_output_units_last_shift: int = Field(ge=0)
    installation_date: date
    last_maintenance_date: date
    maintenance_priority: str = Field(min_length=1, max_length=80)


class ImportRowError(BaseModel):
    row: int
    message: str


class ResourcePreviewResponse(BaseModel):
    records: list[dict[str, object]]
    errors: list[ImportRowError]


class ResourceImportRequest(BaseModel):
    records: list[dict[str, object]] = Field(min_length=1, max_length=10000)


class ResourceImportResponse(BaseModel):
    imported_count: int
    skipped_ids: list[str]
