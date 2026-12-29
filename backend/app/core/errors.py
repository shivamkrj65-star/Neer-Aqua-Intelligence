"""Shared API error response helper."""

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from starlette.exceptions import HTTPException as StarletteHTTPException


class ErrorBody(BaseModel):
    """Standard API error shape required by SPEC.md section 9."""

    code: str
    message: str
    how_to_fix: str


def register_exception_handlers(app: FastAPI) -> None:
    """Register uniform JSON error handlers."""

    @app.exception_handler(StarletteHTTPException)
    @app.exception_handler(HTTPException)
    async def http_exception_handler(
        _: Request, exc: StarletteHTTPException | HTTPException
    ) -> JSONResponse:
        if isinstance(exc.detail, dict) and {"code", "message", "how_to_fix"} <= exc.detail.keys():
            body = exc.detail
        else:
            body = {
                "code": f"HTTP_{exc.status_code}",
                "message": str(exc.detail),
                "how_to_fix": "Check the request URL, method, and parameters.",
            }
        return JSONResponse(status_code=exc.status_code, content=body)

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
        first = exc.errors()[0] if exc.errors() else {}
        loc = ".".join(str(part) for part in first.get("loc", [])) or "request"
        msg = first.get("msg", "Invalid input")
        return JSONResponse(
            status_code=422,
            content={
                "code": "VALIDATION_ERROR",
                "message": f"Invalid value for {loc}: {msg}.",
                "how_to_fix": "Fix the invalid or unknown field and retry the request.",
            },
        )
