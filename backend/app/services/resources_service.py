from __future__ import annotations

import csv
from io import StringIO
from threading import RLock
from typing import Type

from pydantic import BaseModel, ValidationError

from app.schemas.resources import EmployeeRecord, MachineRecord


MAX_CSV_BYTES = 5 * 1024 * 1024
MAX_CSV_ROWS = 10000

_RECORD_MODELS: dict[str, Type[BaseModel]] = {
    "employees": EmployeeRecord,
    "machines": MachineRecord,
}


class ResourcesService:
    """Process-local factory resource records, matching the demo UI storage model."""

    def __init__(self) -> None:
        self._lock = RLock()
        self._records: dict[str, dict[str, dict[str, object]]] = {
            "employees": {},
            "machines": {},
        }

    def _model_for(self, kind: str) -> Type[BaseModel]:
        try:
            return _RECORD_MODELS[kind]
        except KeyError as exc:
            raise ValueError(f"Unknown resource type: {kind}") from exc

    def list_records(self, kind: str) -> list[dict[str, object]]:
        self._model_for(kind)
        with self._lock:
            return [record.copy() for record in self._records[kind].values()]

    def preview_csv(self, kind: str, csv_text: str) -> dict[str, object]:
        model = self._model_for(kind)
        if len(csv_text.encode("utf-8")) > MAX_CSV_BYTES:
            raise ValueError("CSV file exceeds the 5 MB limit.")

        reader = csv.DictReader(StringIO(csv_text.lstrip("\ufeff")))
        if reader.fieldnames is None:
            raise ValueError("The CSV file is empty or has no header row.")

        headers = [header.strip() if header else "" for header in reader.fieldnames]
        if len(headers) != len(set(headers)):
            raise ValueError("The CSV contains duplicate column names.")
        reader.fieldnames = headers

        required_fields = set(model.model_fields)
        missing_fields = sorted(required_fields - set(headers))
        if missing_fields:
            raise ValueError(
                "Missing required columns: " + ", ".join(missing_fields)
            )

        identifier_field = "employee_id" if kind == "employees" else "machine_id"
        records: list[dict[str, object]] = []
        errors: list[dict[str, object]] = []
        seen_ids: set[str] = set()
        with self._lock:
            existing_ids = set(self._records[kind])

        for row_number, row in enumerate(reader, start=2):
            if row_number > MAX_CSV_ROWS + 1:
                errors.append(
                    {
                        "row": row_number,
                        "message": f"CSV exceeds the {MAX_CSV_ROWS:,}-row limit.",
                    }
                )
                break
            if row is None or all(
                value is None or not value.strip() for value in row.values()
            ):
                continue
            if None in row:
                errors.append(
                    {
                        "row": row_number,
                        "message": "Row has more values than the header.",
                    }
                )
                continue

            values = {
                key: value.strip() if value is not None else ""
                for key, value in row.items()
                if key in required_fields
            }
            try:
                record = model.model_validate(values)
            except ValidationError as exc:
                message = "; ".join(
                    f"{'.'.join(str(part) for part in error['loc'])}: {error['msg']}"
                    for error in exc.errors()
                )
                errors.append({"row": row_number, "message": message})
                continue

            record_id = str(getattr(record, identifier_field))
            if record_id in seen_ids:
                errors.append(
                    {
                        "row": row_number,
                        "message": f"Duplicate {identifier_field}: {record_id}.",
                    }
                )
                continue
            if record_id in existing_ids:
                errors.append(
                    {
                        "row": row_number,
                        "message": f"{identifier_field} already exists: {record_id}.",
                    }
                )
                continue

            seen_ids.add(record_id)
            records.append(record.model_dump(mode="json"))

        return {"records": records, "errors": errors}

    def import_records(
        self, kind: str, values: list[dict[str, object]]
    ) -> dict[str, object]:
        model = self._model_for(kind)
        identifier_field = "employee_id" if kind == "employees" else "machine_id"
        validated = [model.model_validate(value) for value in values]
        identifiers = [str(getattr(record, identifier_field)) for record in validated]
        if len(identifiers) != len(set(identifiers)):
            raise ValueError(f"Import contains duplicate {identifier_field} values.")

        imported_count = 0
        skipped_ids: list[str] = []
        with self._lock:
            for record in validated:
                record_id = str(getattr(record, identifier_field))
                if record_id in self._records[kind]:
                    skipped_ids.append(record_id)
                    continue
                self._records[kind][record_id] = record.model_dump(mode="json")
                imported_count += 1

        return {"imported_count": imported_count, "skipped_ids": skipped_ids}


resources_service = ResourcesService()
