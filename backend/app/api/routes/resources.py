from __future__ import annotations

from fastapi import APIRouter, Body, HTTPException
from pydantic import ValidationError

from app.schemas.resources import (
    ResourceImportRequest,
    ResourceImportResponse,
    ResourcePreviewResponse,
)
from app.services.resources_service import resources_service

router = APIRouter(prefix="/resources", tags=["resources"])


@router.get("/{kind}", response_model=list[dict[str, object]])
def list_resources(kind: str) -> list[dict[str, object]]:
    try:
        return resources_service.list_records(kind)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/{kind}/preview", response_model=ResourcePreviewResponse)
def preview_resource_csv(
    kind: str,
    csv_text: str = Body(..., media_type="text/csv"),
) -> dict[str, object]:
    try:
        return resources_service.preview_csv(kind, csv_text)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/{kind}/import", response_model=ResourceImportResponse)
def import_resources(
    kind: str,
    request: ResourceImportRequest,
) -> dict[str, object]:
    try:
        return resources_service.import_records(kind, request.records)
    except ValidationError as exc:
        raise HTTPException(
            status_code=422,
            detail=exc.errors(include_context=False, include_url=False),
        ) from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
